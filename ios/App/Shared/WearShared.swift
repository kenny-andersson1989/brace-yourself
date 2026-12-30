// Delas av appen och widgeten: filen finns i båda målen i Xcode-projektet.
// Här finns datan som webbappen skickar (BracePayload), den delade lagringen i App Group,
// rutan för tid ute på låsskärmen (Live Activity) och knapparna för Siri, Genvägar och widgeten.
import Foundation
import Darwin
import UserNotifications
import WidgetKit
import AppIntents
import ActivityKit

let braceAppGroup = "group.se.braceyourself.app"
let braceEventsNotification = Notification.Name("BraceYourselfEvents")

/// Det webbappen skickar med WidgetData.set (payload() i www/js/device.js). Tider i millisekunder.
struct WatchSummary: Codable {
    var origin: Double
    var day: Double
    var goal: Double
    var theme: String
    var week: [Double]
}

struct BracePayload: Codable {
    var watch: WatchSummary? = nil
    var idx: Int                // nuvarande skena, räknat från 1
    var total: Int
    var next: String? = nil     // nästa bytesdag ÅÅÅÅ-MM-DD, saknas för sista skenan
    var finish: String? = nil   // när sista skenan är klar
    var changeTime: String? = nil
    var out: Double? = nil      // när skenan togs ut, om den är ute
    var inSince: Double? = nil  // när skenan sattes i
    var outMinutes: Int? = nil
    var pauseMinutes: Int? = nil
    var deferNotifications: Bool? = nil
    var repeatBreak: Bool? = nil
    var pauseFollowups: Int? = nil
    var pauseLeft: Double? = nil
    var pauseAt: Double? = nil
    var until: Double? = nil
    var cleanAtNight: Bool? = nil
    var treatmentPaused: Bool? = nil
    var retainer: String? = nil // tid för retainern, i retainerfasen
    var lang: String? = nil     // "sv" eller "en", samma språk som appen
    var at: Double? = nil
}

/// Svenska eller engelska efter språket appen senast använde.
func L(_ sv: String, _ en: String) -> String { BraceStore.load()?.lang == "en" ? en : sv }

enum SetOutResult { case notSetUp, retainer, changed, already }

enum BraceStore {
    static var defaults: UserDefaults? { UserDefaults(suiteName: braceAppGroup) }

    static func load() -> BracePayload? {
        guard let s = defaults?.string(forKey: "widget"), let d = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(BracePayload.self, from: d)
    }

    static func saveJSON(_ json: String) {
        defaults?.set(json, forKey: "widget")
    }

    static func save(_ p: BracePayload) {
        if let d = try? JSONEncoder().encode(p), let s = String(data: d, encoding: .utf8) { saveJSON(s) }
    }

    static func nowMs() -> Double { Date().timeIntervalSince1970 * 1000 }

    private static let groupURL = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: braceAppGroup)
    private static var eventsURL: URL? { groupURL?.appendingPathComponent("wear-events.plist") }

    private static func withEventLock<T>(_ operation: () -> T) -> T? {
        guard let url = groupURL?.appendingPathComponent("wear-events.lock") else { return nil }
        let fd = open(url.path, O_CREAT | O_RDWR, mode_t(S_IRUSR | S_IWUSR))
        guard fd >= 0 else { return nil }
        defer { close(fd) }
        guard flock(fd, LOCK_EX) == 0 else { return nil }
        defer { flock(fd, LOCK_UN) }
        return operation()
    }

    private static func readEvents() -> [[String: Any]] {
        if let url = eventsURL, let data = try? Data(contentsOf: url),
           let list = try? PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [[String: Any]] {
            return list
        }
        let legacy = defaults?.array(forKey: "events") as? [[String: Any]] ?? []
        let migrated = legacy.map { event -> [String: Any] in
            var event = event
            event["id"] = event["id"] ?? UUID().uuidString
            return event
        }
        if !migrated.isEmpty && writeEvents(migrated) { defaults?.removeObject(forKey: "events") }
        return migrated
    }

    @discardableResult
    private static func writeEvents(_ list: [[String: Any]]) -> Bool {
        guard let url = eventsURL else { return false }
        do {
            let data = try PropertyListSerialization.data(fromPropertyList: list, format: .binary, options: 0)
            try data.write(to: url, options: .atomic)
            return true
        } catch { return false }
    }

    private static func appendEvent(_ event: [String: Any]) -> Bool {
        var list = readEvents()
        var event = event
        event["id"] = UUID().uuidString
        list.append(event)
        return writeEvents(list)
    }

    static func pushEvent(_ event: [String: Any]) {
        if withEventLock({ appendEvent(event) }) == true {
            NotificationCenter.default.post(name: braceEventsNotification, object: nil)
        }
    }

    static func pendingEvents() -> [[String: Any]] { withEventLock { readEvents() } ?? [] }

    static func acknowledgeEvents(_ ids: [String]) {
        let ids = Set(ids)
        _ = withEventLock { writeEvents(readEvents().filter { !ids.contains($0["id"] as? String ?? "") }) }
    }

    static func clearEvents() {
        _ = withEventLock {
            if writeEvents([]) { defaults?.removeObject(forKey: "events") }
            defaults?.removeObject(forKey: "widget")
        }
    }

    static func publishJSON(_ json: String) -> Bool {
        withEventLock {
            guard readEvents().isEmpty else { return false }
            if json.isEmpty { defaults?.removeObject(forKey: "widget") } else { saveJSON(json) }
            return true
        } ?? false
    }

    // Samma reserverade id:n som i notify.js. Behåll övriga kalendernotiser.
    private static func scheduleBreak(_ p: BracePayload) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: (9001...9060).map { String($0) })
        guard p.deferNotifications != true, let until = p.until else { return }
        let step = max(15, min(120, p.outMinutes ?? 30))
        let followups = max(0, min(2, p.pauseFollowups ?? (p.repeatBreak == true ? 1 : 0)))
        // Lämna plats för redan bokade besök, skenbyten och andra påminnelser.
        center.getPendingNotificationRequests { pending in
            guard let current = load(), current.out == p.out, current.until == until,
                  current.deferNotifications != true else { return }
            let now = Date()
            let alerts = (0...followups).map { i in
                (index: i, date: Date(timeIntervalSince1970: until / 1000 + Double(i * step * 60)))
            }.filter { $0.date > now }
            // Match the ten-minute gap in notify.js, including pauses started while the app is closed.
            let overlaps = pending.filter { request in
                guard (101...160).contains(Int(request.identifier) ?? -1),
                      let trigger = request.trigger as? UNCalendarNotificationTrigger,
                      !trigger.repeats, let date = trigger.nextTriggerDate() else { return false }
                return alerts.contains { abs($0.date.timeIntervalSince(date)) <= 600 }
            }
            center.removePendingNotificationRequests(withIdentifiers: overlaps.map(\.identifier))
            let other = pending.filter { !(9001...9060).contains(Int($0.identifier) ?? -1) }.count - overlaps.count
            for alert in alerts.prefix(max(0, 64 - other)) {
                let content = UNMutableNotificationContent()
                content.body = L("Sätt i skenan igen.", "Put your aligner back in.")
                if alert.index == 0 && p.cleanAtNight == true {
                    content.title = L("Rengör skenorna inför natten", "Clean your aligners before bed")
                    content.body = L("Pausen är slut", "Break finished") + ". " + content.body
                } else {
                    content.title = alert.index == 0 ? L("Pausen är slut", "Break finished") :
                        L("Skenan är fortfarande ute", "The aligner is still out")
                }
                content.sound = .default
                let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, alert.date.timeIntervalSinceNow), repeats: false)
                let request = UNNotificationRequest(identifier: String(9001 + alert.index), content: content, trigger: trigger)
                center.add(request, withCompletionHandler: nil)
            }
        }
    }

    /// En gammal låsskärmsknapp får aldrig påverka en senare paus.
    @MainActor static func extendPause(since: Double) async {
        let update: (BracePayload, Double, Double)? = withEventLock {
            guard var p = load(), let start = p.out, abs(start - since) < 1, p.retainer == nil else { return nil }
            let now = nowMs().rounded()
            let until = max(now, p.until ?? now) + 300000
            p.until = until
            p.at = now
            guard appendEvent(["t": "extend", "start": start, "at": now, "until": until]) else { return nil }
            save(p)
            return (p, start, until)
        } ?? nil
        guard let (p, start, until) = update else { return }
        scheduleBreak(p)
        NotificationCenter.default.post(name: braceEventsNotification, object: nil)
        WidgetCenter.shared.reloadAllTimelines()
        if #available(iOS 16.2, *) {
            for activity in Activity<WearActivityAttributes>.activities {
                var state = activity.content.state
                guard abs(state.since.timeIntervalSince1970 * 1000 - start) < 1 else { continue }
                state.limit = Date(timeIntervalSince1970: until / 1000)
                await activity.update(ActivityContent(state: state, staleDate: state.limit))
            }
        }
    }

    /// Tar ut (true) eller sätter i (false) skenan från widgeten, Siri eller snabbvalen.
    static func setOut(_ out: Bool) -> SetOutResult {
        let (result, updated): (SetOutResult, BracePayload?) = withEventLock {
            guard var p = load() else { return (.notSetUp, nil) }
            if out && p.retainer != nil { return (.retainer, nil) }
            if (p.out != nil) == out { return (.already, nil) }
            let now = nowMs().rounded()
            if !out, let start = p.out, var summary = p.watch {
                let midnight = Calendar.current.startOfDay(for: Date()).timeIntervalSince1970 * 1000
                if summary.day != midnight {
                    summary.day = midnight
                    summary.origin = midnight
                    summary.week = []
                }
                if now - start >= 60000 {
                    summary.origin += max(0, now - max(start, midnight))
                }
                p.watch = summary
            }
            if !out, let balance = p.pauseLeft, let start = p.pauseAt {
                p.pauseLeft = max(0,balance - max(0,now-start))
            }
            p.pauseAt = now
            let minutes = min(1440, max(1, p.pauseMinutes ?? 30))
            p.until = out ? now + Double(minutes) * 60000 : nil
            p.cleanAtNight = false
            if out { p.out = now; p.inSince = nil } else { p.out = nil; p.inSince = now }
            p.at = now
            guard appendEvent(["t": out ? "out" : "in", "at": now, "minutes": minutes]) else { return (.notSetUp, nil) }
            save(p)
            return (.changed, p)
        } ?? (.notSetUp, nil)
        if let updated {
            scheduleBreak(updated)
            NotificationCenter.default.post(name: braceEventsNotification, object: nil)
            WidgetCenter.shared.reloadAllTimelines()
        }
        return result
    }
}

// MARK: - Tid ute på låsskärmen, i Dynamic Island och på Apple Watch (Live Activity)

@available(iOS 16.1, *)
struct WearActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var budgetEnd: Date?
        var clean: Bool?
        var since: Date   // när skenan togs ut
        var limit: Date   // när den har varit ute för länge
    }
    var idx: Int
}

enum WearActivity {
    /// Visar rutan medan skenan är ute och tar bort den när skenan sitter i. Körs i appen.
    static func sync() {
        guard #available(iOS 16.2, *) else { return }
        let p = BraceStore.load()
        let running = Activity<WearActivityAttributes>.activities.filter {
            $0.activityState == .active || $0.activityState == .stale
        }
        guard let p = p, p.retainer == nil, let out = p.out, let until = p.until else {
            Task { for a in running { await a.end(nil, dismissalPolicy: .immediate) } }
            return
        }
        let since = Date(timeIntervalSince1970: out / 1000)
        let end = max(out + 1000, until)
        let deadline = (p.pauseAt ?? out) + (p.pauseLeft ?? 0)
        let state = WearActivityAttributes.ContentState(budgetEnd:Date(timeIntervalSince1970:deadline/1000),
            clean:p.cleanAtNight,since:since,limit:Date(timeIntervalSince1970:end/1000))
        let content = ActivityContent(state: state, staleDate: state.limit)
        if let current = running.first(where: { abs($0.content.state.since.timeIntervalSince(since)) < 1 }) {
            Task { await current.update(content) }
            return
        }
        Task { for a in running { await a.end(nil, dismissalPolicy: .immediate) } }
        guard state.limit > Date(), ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        _ = try? Activity.request(attributes: WearActivityAttributes(idx: p.idx),
                                  content: content, pushType: nil)
    }
}

// MARK: - Siri, Genvägar, Åtgärdsknappen och knappen i widgeten
// LiveActivityIntent gör att knapparna körs i appen, så att rutan på låsskärmen kan startas och stängas.

@available(iOS 17.0, *)
struct TakeOutIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Ta ut skenan"
    static var description = IntentDescription("Börjar räkna tiden som skenan är ute.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        switch BraceStore.setOut(true) {
        case .retainer: return .result(dialog: "\(L("Paustimern är avstängd i retainerfasen.", "Break timing is off in the retainer phase."))")
        case .notSetUp: return .result(dialog: "\(L("Öppna Brace Yourself och lägg in ditt schema först.", "Open Brace Yourself and enter your schedule first."))")
        case .already: return .result(dialog: "\(L("Skenan är redan ute. Tiden räknas.", "The aligner is already out. The time is counting."))")
        case .changed:
            WearActivity.sync()
            return .result(dialog: "\(L("Skenan är ute. Tiden räknas.", "The aligner is out. The time is counting."))")
        }
    }
}

@available(iOS 17.0, *)
struct ExtendPauseIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Förläng pausen med fem minuter"
    static var isDiscoverable: Bool = false
    @Parameter(title: "Pausens start") var start: Double

    init() {}
    init(since: Date) { start = since.timeIntervalSince1970 * 1000 }

    func perform() async throws -> some IntentResult {
        await BraceStore.extendPause(since: start)
        return .result()
    }
}

@available(iOS 17.0, *)
struct PutInIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Sätt i skenan"
    static var description = IntentDescription("Slutar räkna tiden som skenan är ute.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        switch BraceStore.setOut(false) {
        case .retainer: return .result(dialog: "\(L("Paustimern är avstängd i retainerfasen.", "Break timing is off in the retainer phase."))")
        case .notSetUp: return .result(dialog: "\(L("Öppna Brace Yourself och lägg in ditt schema först.", "Open Brace Yourself and enter your schedule first."))")
        case .already: return .result(dialog: "\(L("Skenan sitter redan i.", "The aligner is already in."))")
        case .changed:
            WearActivity.sync()
            return .result(dialog: "\(L("Skenan sitter i. Bra jobbat!", "The aligner is in. Well done!"))")
        }
    }
}

@available(iOS 17.0, *)
struct ToggleWearIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Ta ut eller sätt i skenan"
    static var isDiscoverable: Bool = false

    func perform() async throws -> some IntentResult {
        let out = BraceStore.load()?.out != nil
        _ = BraceStore.setOut(!out)
        WearActivity.sync()
        return .result()
    }
}
