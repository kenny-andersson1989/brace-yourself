// Delas av appen och widgeten: filen finns i båda målen i Xcode-projektet.
// Här finns datan som webbappen skickar (BracePayload), den delade lagringen i App Group,
// rutan för tid ute på låsskärmen (Live Activity) och knapparna för Siri, Genvägar och widgeten.
import Foundation
import WidgetKit
import AppIntents
import ActivityKit

let braceAppGroup = "group.se.braceyourself.app"
let braceEventsNotification = Notification.Name("BraceYourselfEvents")

/// Det webbappen skickar med WidgetData.set (payload() i www/js/device.js). Tider i millisekunder.
struct BracePayload: Codable {
    var idx: Int                // nuvarande skena, räknat från 1
    var total: Int
    var next: String? = nil     // nästa bytesdag ÅÅÅÅ-MM-DD, saknas för sista skenan
    var finish: String? = nil   // när sista skenan är klar
    var changeTime: String? = nil
    var out: Double? = nil      // när skenan togs ut, om den är ute
    var inSince: Double? = nil  // när skenan sattes i
    var outMinutes: Int? = nil
    var pauseLeft: Double? = nil
    var pauseAt: Double? = nil
    var until: Double? = nil
    var cleanAtNight: Bool? = nil
    var retainer: String? = nil // tid för retainern, i retainerfasen
    var lang: String? = nil     // "sv" eller "en", samma språk som appen
    var at: Double? = nil
}

/// Svenska eller engelska efter språket appen senast använde.
func L(_ sv: String, _ en: String) -> String { BraceStore.load()?.lang == "en" ? en : sv }

enum SetOutResult { case notSetUp, changed, already }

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

    /// Något som gjorts utanför appen. Webbappen hämtar listan (WidgetData.take) och lägger in det.
    static func pushEvent(_ e: [String: Any]) {
        var list = (defaults?.array(forKey: "events") as? [[String: Any]]) ?? []
        list.append(e)
        defaults?.set(list, forKey: "events")
        NotificationCenter.default.post(name: braceEventsNotification, object: nil)
    }

    static func takeEvents() -> [[String: Any]] {
        let list = (defaults?.array(forKey: "events") as? [[String: Any]]) ?? []
        defaults?.removeObject(forKey: "events")
        return list
    }

    /// Tar ut (true) eller sätter i (false) skenan från widgeten, Siri eller snabbvalen.
    static func setOut(_ out: Bool) -> SetOutResult {
        guard var p = load() else { return .notSetUp }
        if (p.out != nil) == out { return .already }
        let now = nowMs()
        if !out, let balance = p.pauseLeft, let start = p.pauseAt {
            p.pauseLeft = max(0,balance - max(0,now-start))
        }
        p.pauseAt = now
        p.until = nil
        p.cleanAtNight = false
        if out { p.out = now; p.inSince = nil } else { p.out = nil; p.inSince = now }
        p.at = now
        save(p)
        pushEvent(["t": out ? "out" : "in", "at": now])
        WidgetCenter.shared.reloadAllTimelines()
        return .changed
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
        let running = Activity<WearActivityAttributes>.activities.filter { $0.activityState == .active }
        guard let out = p?.out else {
            Task { for a in running { await a.end(nil, dismissalPolicy: .immediate) } }
            return
        }
        let since = Date(timeIntervalSince1970: out / 1000)
        let mins = Double(p?.outMinutes ?? 30)
        let end = max(out + 1000,p?.until ?? (out + mins * 60000))
        let deadline = (p?.pauseAt ?? out) + (p?.pauseLeft ?? mins * 60000)
        let state = WearActivityAttributes.ContentState(budgetEnd:Date(timeIntervalSince1970:deadline/1000),
            clean:p?.cleanAtNight,since:since,limit:Date(timeIntervalSince1970:end/1000))
        if let current = running.first(where: { abs($0.content.state.since.timeIntervalSince(since)) < 1 }) {
            Task { await current.update(ActivityContent(state:state,staleDate:nil)) }
            return
        }
        Task { for a in running { await a.end(nil, dismissalPolicy: .immediate) } }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        _ = try? Activity.request(attributes: WearActivityAttributes(idx: p?.idx ?? 0),
                                  content: ActivityContent(state: state, staleDate: nil), pushType: nil)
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
        case .notSetUp: return .result(dialog: "\(L("Öppna Brace Yourself och lägg in ditt schema först.", "Open Brace Yourself and enter your schedule first."))")
        case .already: return .result(dialog: "\(L("Skenan är redan ute. Tiden räknas.", "The aligner is already out. The time is counting."))")
        case .changed:
            WearActivity.sync()
            return .result(dialog: "\(L("Skenan är ute. Tiden räknas.", "The aligner is out. The time is counting."))")
        }
    }
}

@available(iOS 17.0, *)
struct PutInIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Sätt i skenan"
    static var description = IntentDescription("Slutar räkna tiden som skenan är ute.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        switch BraceStore.setOut(false) {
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
