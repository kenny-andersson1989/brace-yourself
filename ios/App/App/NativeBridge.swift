// Appens egna tillägg till Capacitor: data till widgeten och snabbvalen (WidgetData)
// och bytesdagar och besök i iPhonens kalender (CalendarSync). Webbappen anropar dem från www/js/device.js.
import UIKit
import WebKit
import AVKit
import Capacitor
import WidgetKit
import EventKit
import EventKitUI
import MapKit
import CoreLocation
import UserNotifications

// Tar emot det widgeten ska visa och lämnar tillbaka det som gjorts i widgeten, med Siri eller snabbvalen.
@objc(WidgetDataPlugin)
public class WidgetDataPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetDataPlugin"
    public let jsName = "WidgetData"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "lockStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "lockChange", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "currentIcon", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chooseIcon", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "take", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "acknowledge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearEvents", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleReminders", returnType: CAPPluginReturnPromise),
    ]
    private var observer: NSObjectProtocol?

    override public func load() {
        // Siri eller ett snabbval medan appen är öppen: säg till webbappen att hämta händelserna.
        observer = NotificationCenter.default.addObserver(forName: braceEventsNotification, object: nil, queue: .main) { [weak self] _ in
            self?.notifyListeners("events", data: [:])
        }
    }

    @objc func lockStatus(_ call: CAPPluginCall) {
        call.resolve(["enabled": JournalLock.shared.enabled])
    }
    @objc func lockChange(_ call: CAPPluginCall) {
        guard let value = call.getBool("enabled") else { call.reject("missing"); return }
        DispatchQueue.main.async {
            JournalLock.shared.configure(value) { ok in
                if ok { call.resolve() } else { call.reject("cancelled") }
            }
        }
    }
    @objc func currentIcon(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["name": UIApplication.shared.alternateIconName ?? "Original"])
        }
    }

    @objc func chooseIcon(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), ["Original","Mint","Ocean","Sand","Coral"].contains(name) else { call.reject("icon"); return }
        DispatchQueue.main.async {
            guard UIApplication.shared.supportsAlternateIcons else { call.reject("unsupported"); return }
            UIApplication.shared.setAlternateIconName(name == "Original" ? nil : name) { error in
                if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
            }
        }
    }

    @objc func set(_ call: CAPPluginCall) {
        let json = call.getString("json") ?? ""
        guard BraceStore.publishJSON(json) else { call.reject("Pending device actions", "pending"); return }
        WidgetCenter.shared.reloadAllTimelines()
        DispatchQueue.main.async {
            PhoneLink.shared.publish()
            QuickActions.update()
            WearActivity.sync()
        }
        call.resolve()
    }

    @objc func take(_ call: CAPPluginCall) {
        call.resolve(["events": BraceStore.pendingEvents()])
    }

    @objc func acknowledge(_ call: CAPPluginCall) {
        BraceStore.acknowledgeEvents(call.getArray("ids", String.self) ?? [])
        call.resolve()
    }

    @objc func clearEvents(_ call: CAPPluginCall) {
        BraceStore.clearEvents()
        call.resolve()
    }

    @objc func scheduleReminders(_ call: CAPPluginCall) {
        let reminders = call.getArray("notifications", JSObject.self) ?? []
        Task {
            let center = UNUserNotificationCenter.current()
            do {
                for reminder in reminders {
                    guard let id = reminder["id"] as? Int, let schedule = reminder["schedule"] as? JSObject else {
                        call.reject("Invalid reminder", "invalid"); return
                    }
                    let trigger: UNNotificationTrigger
                    if let time = (reminder["timestamp"] as? NSNumber)?.doubleValue {
                        let delay = time / 1000 - Date().timeIntervalSince1970
                        if delay <= 0 { continue }
                        trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
                    } else if let on = schedule["on"] as? JSObject {
                        var date = DateComponents()
                        date.year = on["year"] as? Int
                        date.month = on["month"] as? Int
                        date.day = on["day"] as? Int
                        date.weekday = on["weekday"] as? Int
                        date.hour = on["hour"] as? Int
                        date.minute = on["minute"] as? Int
                        date.second = on["second"] as? Int
                        if let zone = on["timeZone"] as? String { date.timeZone = TimeZone(identifier: zone) }
                        let calendarTrigger = UNCalendarNotificationTrigger(dateMatching: date, repeats: reminder["repeat"] as? Bool ?? false)
                        guard calendarTrigger.nextTriggerDate() != nil else { continue }
                        trigger = calendarTrigger
                    } else {
                        call.reject("Invalid schedule", "invalid"); return
                    }
                    let content = UNMutableNotificationContent()
                    content.title = reminder["title"] as? String ?? ""
                    content.body = reminder["body"] as? String ?? ""
                    content.sound = .default
                    if let extra = reminder["extra"] as? JSObject { content.userInfo["cap_extra"] = extra }
                    try await center.add(UNNotificationRequest(identifier: String(id), content: content, trigger: trigger))
                }
                call.resolve()
            } catch {
                call.reject("Could not schedule reminder", "failed", error)
            }
        }
    }
}

// Snabbvalen när man håller fingret på appikonen.
enum QuickActions {
    static func update() {
        guard let p = BraceStore.load() else { UIApplication.shared.shortcutItems = []; return }
        let out = p.out != nil
        let photo = UIApplicationShortcutItem(type: "photos", localizedTitle: L("Ta foton", "Take photos"),
                                              localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: "camera"), userInfo: nil)
        let wear = UIApplicationShortcutItem(type: out ? "in" : "out",
                                            localizedTitle: out ? L("Sätt i skenan", "Put aligner in") : L("Ta ut skenan", "Take aligner out"),
                                            localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: out ? "checkmark.circle" : "timer"), userInfo: nil)
        UIApplication.shared.shortcutItems = p.retainer == nil ? [wear, photo] : [photo]
    }

    static func handle(_ item: UIApplicationShortcutItem) -> Bool {
        switch item.type {
        case "out": _ = BraceStore.setOut(true)
        case "in": _ = BraceStore.setOut(false)
        case "photos": BraceStore.pushEvent(["t": "tab", "v": "foton"])
        default: return false
        }
        WearActivity.sync()
        update()
        return true
    }
}

// Bytesdagar och besök i en egen kalender som heter Brace Yourself.
@objc(CalendarSyncPlugin)
public class CalendarSyncPlugin: CAPPlugin, CAPBridgedPlugin, EKEventEditViewDelegate {
    public let identifier = "CalendarSyncPlugin"
    public let jsName = "CalendarSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "addVisit", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
    ]
    private let store = EKEventStore()
    private let key = "calendarId"

    private func access(_ done: @escaping (Bool) -> Void) {
        if #available(iOS 17.0, *) {
            store.requestFullAccessToEvents { ok, _ in done(ok) }
        } else {
            store.requestAccess(to: .event) { ok, _ in done(ok) }
        }
    }

    private func calendar(create: Bool) -> EKCalendar? {
        if let id = UserDefaults.standard.string(forKey: key), let c = store.calendar(withIdentifier: id) { return c }
        guard create else { return nil }
        let local = store.sources.first { $0.sourceType == .local }
        let icloud = store.sources.first { $0.sourceType == .calDAV && $0.title.lowercased().contains("icloud") }
        for source in [icloud, store.defaultCalendarForNewEvents?.source, local].compactMap({ $0 }) {
            let c = EKCalendar(for: .event, eventStore: store)
            c.title = "Brace Yourself"
            c.cgColor = UIColor(red: 0, green: 1, blue: 0.48, alpha: 1).cgColor
            c.source = source
            if (try? store.saveCalendar(c, commit: true)) != nil {
                UserDefaults.standard.set(c.calendarIdentifier, forKey: key)
                return c
            }
        }
        return nil
    }

    private func num(_ v: Any?) -> Double? {
        if let n = v as? NSNumber { return n.doubleValue }
        return v as? Double
    }

    private var editorCall: CAPPluginCall?

    @objc func addVisit(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 17, *) {
                // EventKit UI lets the user save a single event without granting read access.
                self.presentVisit(call)
            } else {
                self.access { ok in
                    DispatchQueue.main.async {
                        guard ok else { call.reject("Calendar access", "denied"); return }
                        self.presentVisit(call)
                    }
                }
            }
        }
    }

    private func presentVisit(_ call: CAPPluginCall) {
        guard editorCall == nil, let host = bridge?.viewController, host.presentedViewController == nil,
              let start = call.getDouble("start"), let end = call.getDouble("end") else {
            call.reject("Calendar unavailable", "failed"); return
        }
        let editor = EKEventEditViewController()
        let event = EKEvent(eventStore: store)
        event.title = call.getString("title")
        event.startDate = Date(timeIntervalSince1970: start / 1000)
        event.endDate = Date(timeIntervalSince1970: end / 1000)
        event.isAllDay = call.getBool("allDay") ?? false
        event.timeZone = call.getString("timeZone").flatMap(TimeZone.init(identifier:))
        event.location = call.getString("location")
        event.notes = call.getString("notes")
        editor.eventStore = store
        editor.event = event
        editor.editViewDelegate = self
        editorCall = call
        host.present(editor, animated: true)
    }

    public func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
        controller.dismiss(animated: true)
        editorCall?.resolve(["saved": action == .saved])
        editorCall = nil
    }

    @objc func sync(_ call: CAPPluginCall) {
        let events = call.getArray("events", JSObject.self) ?? []
        access { ok in
            DispatchQueue.main.async {
                guard ok else { call.reject("Kalendern är inte tillåten.", "denied"); return }
                guard let cal = self.calendar(create: true) else { call.reject("Kalendern gick inte att skapa.", "failed"); return }
                let defaults = UserDefaults.standard
                let eventKey = "\(self.key).events.\(cal.calendarIdentifier)"
                let recorded = defaults.dictionary(forKey: eventKey) as? [String: String] ?? [:]
                var updated: [String: EKEvent] = [:]
                do {
                    for o in events {
                        guard let id = o["id"] as? String, let timestamp = self.num(o["start"]) else { continue }
                        let start = Date(timeIntervalSince1970: timestamp / 1000)
                        let title = o["title"] as? String ?? "Brace Yourself"
                        let marker = URL(string: "braceyourself://calendar/\(id)")
                        let existing = recorded[id].flatMap { self.store.event(withIdentifier: $0) }
                        let nearby = self.store.events(matching: self.store.predicateForEvents(
                            withStart: start.addingTimeInterval(-86400), end: start.addingTimeInterval(86400), calendars: [cal]))
                        let previous = nearby.first { $0.url == marker || ($0.url == nil && $0.title == title &&
                            abs($0.startDate.timeIntervalSince(start)) < 60 && ($0.notes ?? "") == (o["notes"] as? String ?? "")) }
                        let ev = existing ?? previous ?? EKEvent(eventStore: self.store)
                        ev.calendar = cal
                        ev.title = title
                        ev.url = marker
                        ev.startDate = start
                        ev.endDate = Date(timeIntervalSince1970: (self.num(o["end"]) ?? start.timeIntervalSince1970 * 1000 + 3600000) / 1000)
                        ev.location = o["location"] as? String
                        ev.isAllDay = (o["allDay"] as? Bool) ?? false
                        ev.timeZone = (o["timeZone"] as? String).flatMap(TimeZone.init(identifier:))
                        ev.notes = o["notes"] as? String
                        try self.store.save(ev, span: .thisEvent, commit: false)
                        updated[id] = ev
                    }
                    if defaults.object(forKey: eventKey) == nil {
                        // Older releases did not tag changes. Only remove recognizable app entries.
                        let from = Date().addingTimeInterval(-2 * 86400)
                        let until = from.addingTimeInterval(3 * 365 * 86400)
                        let legacy = self.store.events(matching: self.store.predicateForEvents(withStart: from, end: until, calendars: [cal]))
                        let used = Set(updated.values.compactMap { $0.eventIdentifier })
                        for event in legacy where event.url == nil && !used.contains(event.eventIdentifier) {
                            let notes = event.notes ?? ""
                            let title = event.title ?? ""
                            if ["Från Brace Yourself", "From Brace Yourself"].contains(notes) &&
                                (title.hasPrefix("Byt till skena ") || title.hasPrefix("Switch to aligner ") ||
                                 ["Sista skenan klar", "Last aligner done"].contains(title)) {
                                try self.store.remove(event, span: .thisEvent, commit: false)
                            }
                        }
                    }
                    for (id, identifier) in recorded where updated[id] == nil {
                        if let event = self.store.event(withIdentifier: identifier), event.calendar.calendarIdentifier == cal.calendarIdentifier {
                            try self.store.remove(event, span: .thisEvent, commit: false)
                        }
                    }
                    try self.store.commit()
                    defaults.set(updated.compactMapValues { $0.eventIdentifier }, forKey: eventKey)
                    call.resolve(["count": updated.count])
                } catch {
                    self.store.reset()
                    call.reject("Kalendern kunde inte uppdateras.", "failed")
                }
            }
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let id = UserDefaults.standard.string(forKey: key) else { call.resolve(); return }
        access { ok in
            DispatchQueue.main.async {
                guard ok else { call.reject("Calendar access", "denied"); return }
                do {
                    if let cal = self.calendar(create: false) { try self.store.removeCalendar(cal, commit: true) }
                    UserDefaults.standard.removeObject(forKey: self.key)
                    UserDefaults.standard.removeObject(forKey: "\(self.key).events.\(id)")
                    call.resolve()
                } catch {
                    self.store.reset()
                    call.reject("Could not remove calendar", "failed", error)
                }
            }
        }
    }
}

@objc(ClinicSearchPlugin)
public class ClinicSearchPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "ClinicSearchPlugin"
    public let jsName = "ClinicSearch"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "suggest", returnType: CAPPluginReturnPromise)]
    private var suggestion: MKLocalSearch?
    private var suggestionCall: CAPPluginCall?
    private var suggestionManager: CLLocationManager?
    private var suggestionTimeout: Timer?
    private var recentLocation: CLLocation?

    @objc func suggest(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let query = (call.getString("query") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard query.count >= 3 else { call.resolve(["items": [JSObject]()]); return }
            let previous = self.suggestion
            self.suggestion = nil
            self.suggestionCall?.reject("Search replaced", "cancelled")
            self.suggestionCall = call
            previous?.cancel()

            if self.suggestionManager != nil { return }
            let manager = CLLocationManager()
            self.suggestionManager = manager
            manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            manager.delegate = self
        }
    }

    private func startSuggestion(near origin: CLLocation?) {
        suggestionTimeout?.invalidate()
        suggestionTimeout = nil
        suggestionManager?.delegate = nil
        suggestionManager = nil
        guard let call = suggestionCall, let query = call.getString("query") else { return }
        let lookup = Self.lookup(query.trimmingCharacters(in: .whitespacesAndNewlines), near: origin)
        suggestion = lookup
        lookup.start { [weak self] response, error in
            guard let self = self, self.suggestion === lookup else { return }
            self.suggestion = nil
            self.suggestionCall = nil
            if let error = error, (error as? MKError)?.code != .placemarkNotFound {
                call.reject("Search failed", "search")
                return
            }
            let items = Self.clinics(response?.mapItems ?? [], near: origin)
            call.resolve(["items": items])
        }
    }

    private static func lookup(_ query: String, near origin: CLLocation?) -> MKLocalSearch {
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = query
        request.resultTypes = .pointOfInterest
        if let origin = origin {
            request.region = MKCoordinateRegion(center: origin.coordinate, latitudinalMeters: 30000, longitudinalMeters: 30000)
        }
        return MKLocalSearch(request: request)
    }

    private static func clinics(_ items: [MKMapItem], near origin: CLLocation?) -> [JSObject] {
        guard let origin = origin else { return Array(items.compactMap(Self.clinic).prefix(6)) }
        return items.compactMap { item -> (Double, JSObject)? in
            guard let clinic = Self.clinic(item) else { return nil }
            let distance = item.placemark.location?.distance(from: origin) ?? .infinity
            return (distance, clinic)
        }.sorted { $0.0 < $1.0 }.prefix(6).map { $0.1 }
    }

    private static func clinic(_ item: MKMapItem) -> JSObject? {
        guard let name = item.name, !name.isEmpty else { return nil }
        let p = item.placemark
        let street = [p.thoroughfare, p.subThoroughfare].compactMap { $0 }.joined(separator: " ")
        let address = [street, p.locality ?? p.subAdministrativeArea ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")
        return ["clinic": name, "phone": item.phoneNumber ?? "", "address": address]
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard manager === suggestionManager else { return }
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedAlways, .authorizedWhenInUse:
            if let location = recentLocation, abs(location.timestamp.timeIntervalSinceNow) < 30 {
                startSuggestion(near: location)
                return
            }
            guard suggestionTimeout == nil else { return }
            suggestionTimeout = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in
                self?.startSuggestion(near: nil)
            }
            manager.requestLocation()
        default:
            recentLocation = nil
            startSuggestion(near: nil)
        }
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard manager === suggestionManager else { return }
        startSuggestion(near: nil)
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard manager === suggestionManager else { return }
        recentLocation = locations.last
        startSuggestion(near: recentLocation)
    }
}

@objc(AppBackgroundPlugin)
public class AppBackgroundPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppBackgroundPlugin"
    public let jsName = "AppBackground"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "setColor", returnType: CAPPluginReturnPromise)]

    @objc func setColor(_ call: CAPPluginCall) {
        guard let hex = call.getString("color"), let color = UIColor.capacitor.color(fromHex: hex) else {
            call.reject("Invalid background color")
            return
        }
        DispatchQueue.main.async {
            let webView = self.bridge?.webView
            webView?.backgroundColor = color
            webView?.scrollView.backgroundColor = color
            webView?.underPageBackgroundColor = color
            webView?.window?.backgroundColor = color
            call.resolve()
        }
    }
}

@objc(CameraControlsPlugin)
public class CameraControlsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CameraControlsPlugin"
    public let jsName = "CameraControls"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "setState", returnType: CAPPluginReturnPromise)]
    private var shutterInteraction: UIInteraction?
    private var trackingOrientation = false
    private var angle = 0

    @objc func setState(_ call: CAPPluginCall) {
        let open = call.getBool("open") ?? false
        let ready = open && (call.getBool("ready") ?? false)
        DispatchQueue.main.async {
            self.trackOrientation(open)
            if let controller = self.bridge?.viewController as? BridgeViewController {
                if #available(iOS 17.2, *) {
                    if ready, self.shutterInteraction == nil {
                        let interaction = AVCaptureEventInteraction { [weak self] event in
                            if event.phase == .ended { self?.notifyListeners("shutter", data: [:]) }
                        }
                        controller.view.addInteraction(interaction)
                        self.shutterInteraction = interaction
                    }
                    (self.shutterInteraction as? AVCaptureEventInteraction)?.isEnabled = ready
                }
            }
            if self.trackingOrientation { call.resolve(["angle": self.angle]) }
            else { call.resolve() }
        }
    }

    private func trackOrientation(_ open: Bool) {
        guard UIDevice.current.userInterfaceIdiom == .phone, open != trackingOrientation else { return }
        trackingOrientation = open
        if open {
            NotificationCenter.default.addObserver(self, selector: #selector(orientationChanged(_:)),
                name: UIDevice.orientationDidChangeNotification, object: nil)
            UIDevice.current.beginGeneratingDeviceOrientationNotifications()
            angle = deviceAngle ?? 0
        } else {
            NotificationCenter.default.removeObserver(self, name: UIDevice.orientationDidChangeNotification, object: nil)
            UIDevice.current.endGeneratingDeviceOrientationNotifications()
            angle = 0
        }
    }

    private var deviceAngle: Int? {
        switch UIDevice.current.orientation {
        case .portrait: return 0
        case .landscapeLeft: return 90
        case .landscapeRight: return -90
        case .portraitUpsideDown: return 180
        default: return nil
        }
    }

    @objc private func orientationChanged(_ notification: Notification) {
        guard trackingOrientation, let next = deviceAngle, next != angle else { return }
        angle = next
        notifyListeners("orientation", data: ["angle": next])
    }
}

// Samma vy som Capacitor, med appens egna tillägg inlagda.
class BridgeViewController: CAPBridgeViewController {
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        UIDevice.current.userInterfaceIdiom == .phone ? .portrait : super.supportedInterfaceOrientations
    }

    override open func capacitorDidLoad() {
        webView?.isOpaque = true
        webView?.underPageBackgroundColor = webView?.backgroundColor
        bridge?.registerPluginInstance(AppBackgroundPlugin())
        bridge?.registerPluginInstance(CameraControlsPlugin())
        bridge?.registerPluginInstance(ClinicSearchPlugin())
        bridge?.registerPluginInstance(WidgetDataPlugin())
        bridge?.registerPluginInstance(CalendarSyncPlugin())
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        view.window?.backgroundColor = webView?.backgroundColor
    }
}

import WatchConnectivity

// Share only schedule and wear summaries. Photos and notes stay on the phone.
final class PhoneLink: NSObject, WCSessionDelegate {
    static let shared = PhoneLink()
    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }
    private func snapshot() -> [String:Any] {
        guard let p = BraceStore.load() else { return ["index":0] }
        if let time = p.retainer { return ["index":p.idx, "retainer":time, "english":p.lang == "en"] }
        var result: [String:Any] = ["index":p.idx,"total":p.total,"start":p.out ?? 0.0,
            "english":p.lang == "en", "until":p.until ?? 0, "next":p.next ?? "",
            "finish":p.finish ?? "", "minutes":p.pauseMinutes ?? 30, "treatmentPaused":p.treatmentPaused == true]
        if let w = p.watch {
            result["origin"] = w.origin
            result["day"] = w.day
            result["goal"] = w.goal
            result["theme"] = w.theme
            result["week"] = w.week
        }
        return result
    }
    func publish() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isPaired,session.isWatchAppInstalled else { return }
        try? session.updateApplicationContext(snapshot())
    }
    func session(_ session:WCSession, activationDidCompleteWith activationState:WCSessionActivationState,error:Error?) { publish() }
    func sessionDidBecomeInactive(_ session:WCSession) {}
    func sessionDidDeactivate(_ session:WCSession) { activate() }
    func session(_ session:WCSession,didReceiveMessage message:[String:Any],replyHandler:@escaping ([String:Any])->Void) {
        DispatchQueue.main.async {
            if let desired = message["out"] as? Bool, let current = BraceStore.load(),
               current.retainer == nil,
               (message["expected"] as? Double ?? (current.out ?? 0)) == (current.out ?? 0) {
                if case .changed = BraceStore.setOut(desired) {
                    QuickActions.update()
                    WearActivity.sync()
                    self.publish()
                }
            }
            replyHandler(self.snapshot())
        }
    }
}
