// Widgeten på hemskärmen och låsskärmen: skena, nästa byte och om skenan är ute, med en knapp för att
// ta ut och sätta i den. Här finns också rutan för tid ute på låsskärmen och i Dynamic Island (Live Activity),
// som också syns i Apple Watch Smart Stack. Datan kommer från appen via App Group (WearShared.swift).
import WidgetKit
import SwiftUI
import AppIntents
import ActivityKit

private let green = Color(red: 0.47, green: 0.94, blue: 0.78)
private let bg = Color(red: 0.012, green: 0.027, blue: 0.035)
private let muted = Color(red: 0.55, green: 0.60, blue: 0.61)
private let warn = Color(red: 1, green: 0.72, blue: 0.3)

struct BraceEntry: TimelineEntry {
    let date: Date
    let data: BracePayload?
}

private let dayFormat: DateFormatter = {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f
}()

private func sample() -> BracePayload {
    BracePayload(idx: 14, total: 32, next: dayFormat.string(from: Date().addingTimeInterval(4 * 86400)),
                 inSince: (Date().timeIntervalSince1970 - 3 * 3600) * 1000, outMinutes: 30)
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> BraceEntry { BraceEntry(date: Date(), data: sample()) }

    func getSnapshot(in context: Context, completion: @escaping (BraceEntry) -> Void) {
        completion(BraceEntry(date: Date(), data: context.isPreview ? (BraceStore.load() ?? sample()) : BraceStore.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<BraceEntry>) -> Void) {
        // Dagarna till bytet räknas om vid midnatt, även om appen inte öppnas.
        let cal = Calendar.current
        let midnight = cal.startOfDay(for: cal.date(byAdding: .day, value: 1, to: Date()) ?? Date())
        completion(Timeline(entries: [BraceEntry(date: Date(), data: BraceStore.load())], policy: .after(midnight)))
    }
}

// MARK: - Texter

private func daysUntil(_ s: String?, from now: Date) -> Int? {
    guard let s = s, let d = dayFormat.date(from: s) else { return nil }
    let cal = Calendar.current
    return cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day
}

/// Stor rad och liten rad om nästa byte.
private func changeText(_ p: BracePayload, _ now: Date) -> (String, String) {
    if let t = p.retainer { return ("Retainer", L("i natt kl \(t)", "tonight at \(t)")) }
    if p.treatmentPaused == true { return (L("Pausad", "Paused"), L("behandling", "treatment")) }
    guard let n = daysUntil(p.next, from: now) else { return (L("Sista", "Last"), L("skenan", "aligner")) }
    if n < 0 { return (L("Försenat byte", "Switch overdue"), L("till skena \(p.idx + 1)", "to aligner \(p.idx + 1)")) }
    if n == 0 { return (L("Byt idag", "Switch today"), L("till skena \(p.idx + 1)", "to aligner \(p.idx + 1)")) }
    if n == 1 { return (L("Imorgon", "Tomorrow"), L("byt till skena \(p.idx + 1)", "switch to aligner \(p.idx + 1)")) }
    return (L("\(n) dagar", "\(n) days"), L("till skena \(p.idx + 1)", "to aligner \(p.idx + 1)"))
}

private func shortChange(_ p: BracePayload, _ now: Date) -> String {
    if p.retainer != nil { return L("Retainer i natt", "Retainer tonight") }
    if p.treatmentPaused == true { return L("Behandlingen är pausad", "Treatment paused") }
    guard let n = daysUntil(p.next, from: now) else { return L("Sista skenan", "Last aligner") }
    if n < 0 { return L("Försenat byte", "Switch overdue") }
    if n == 0 { return L("Byt idag", "Switch today") }
    if n == 1 { return L("Byt imorgon", "Switch tomorrow") }
    return L("Byt om \(n) d", "Switch in \(n) d")
}

private func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

private let clock: DateFormatter = {
    let f = DateFormatter()
    f.dateFormat = "HH:mm"
    return f
}()

private func breakTimer(_ p: BracePayload, _ start: Double) -> Text {
    let end = p.until ?? (start + Double(p.outMinutes ?? 30) * 60000)
    return Text(timerInterval: date(start)...date(max(start + 1000, end)), countsDown: true)
}

// MARK: - Vyer

struct WearLine: View {
    let p: BracePayload
    var body: some View {
        if let out = p.out {
            HStack(spacing: 4) {
                Image(systemName: "timer")
                Text(L("Kvar ", "Left "))
                breakTimer(p, out).monospacedDigit()
            }
            .font(.caption.weight(.semibold))
            .foregroundStyle(warn)
        } else if let i = p.inSince {
            HStack(spacing: 4) {
                Circle().fill(green).frame(width: 6, height: 6)
                Text(L("I sedan \(clock.string(from: date(i)))", "In since \(clock.string(from: date(i)))"))
            }
            .font(.caption)
            .foregroundStyle(muted)
        }
    }
}

struct ChangeBlock: View {
    let p: BracePayload
    let now: Date
    var compact = false
    var body: some View {
        let (big, small) = changeText(p, now)
        VStack(alignment: .leading, spacing: 2) {
            Text(p.retainer != nil ? L("Retainerfas", "Retainer phase") : L("Skena \(p.idx) / \(p.total)", "Aligner \(p.idx) / \(p.total)"))
                .font(.caption2.weight(.medium)).foregroundStyle(muted)
            if !compact { Spacer(minLength: 2) }
            Text(big).font(.system(size: compact ? 22 : 26, weight: .semibold)).foregroundStyle(.white)
                .lineLimit(1).minimumScaleFactor(0.6)
            Text(small).font(compact ? .caption2 : .caption).foregroundStyle(green)
                .lineLimit(compact ? 1 : nil).minimumScaleFactor(compact ? 0.75 : 1)
        }
    }
}

struct ToggleButton: View {
    let out: Bool
    var body: some View {
        Group {
            if out {
                Button(intent: PutInIntent()) {
                    Label(L("Sätt i","Put in"), systemImage: "checkmark").frame(maxWidth: .infinity)
                }
            } else {
                Button(intent: TakeOutIntent()) {
                    Label(L("Ta ut","Take out"), systemImage: "timer").frame(maxWidth: .infinity)
                }
            }
        }
        .font(.caption.weight(.semibold))
        .tint(out ? green : Color(red: 0.04, green: 0.19, blue: 0.21))
        .foregroundStyle(out ? bg : green)
    }
}

struct BraceWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: BraceEntry

    var body: some View {
        content.containerBackground(for: .widget) { bg }
    }

    @ViewBuilder var content: some View {
        if let p = entry.data {
            switch family {
            case .accessoryCircular:
                ZStack {
                    AccessoryWidgetBackground()
                    if let out = p.out {
                        VStack(spacing: 0) {
                            Image(systemName: "timer").font(.caption2)
                            breakTimer(p, out).font(.system(size: 11, weight: .semibold)).monospacedDigit()
                                .multilineTextAlignment(.center)
                        }
                    } else if let n = daysUntil(p.next, from: entry.date), p.retainer == nil {
                        VStack(spacing: -2) {
                            Text("\(max(0, n))").font(.system(size: 22, weight: .semibold))
                            Text(n == 1 ? L("dag", "day") : L("dagar", "days")).font(.system(size: 9))
                        }
                    } else {
                        Image(systemName: "mouth")
                    }
                }
                .widgetAccentable()
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Text(p.retainer != nil ? L("Retainerfas", "Retainer phase") : L("Skena \(p.idx) av \(p.total)", "Aligner \(p.idx) of \(p.total)")).font(.headline).widgetAccentable()
                    if let out = p.out {
                        HStack {
                            breakTimer(p, out).monospacedDigit().minimumScaleFactor(0.7)
                            Button(intent: PutInIntent()) {
                                Image(systemName: "checkmark.circle.fill")
                            }.accessibilityLabel(L("Sätt i skenan","Put aligner back"))
                        }
                    } else {
                        Text(shortChange(p, entry.date)).font(.caption)
                    }
                }
            case .accessoryInline:
                if let out = p.out {
                    Text(L("Paus kvar", "Break left") + " ") + breakTimer(p, out)
                } else {
                    Text(p.retainer != nil ? L("Retainer i natt", "Retainer tonight") : L("Skena", "Aligner") + " \(p.idx) · \(shortChange(p, entry.date))")
                }
            case .systemMedium:
                HStack(spacing: 14) {
                    ChangeBlock(p: p, now: entry.date)
                    VStack(alignment: .leading, spacing: 8) {
                        Text(p.out != nil ? L("Skenan är ute", "The aligner is out") : L("Skenan sitter i", "The aligner is in"))
                            .font(.caption.weight(.medium)).foregroundStyle(.white)
                        WearLine(p: p)
                        Spacer(minLength: 0)
                        if p.retainer == nil { ToggleButton(out: p.out != nil) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            default:
                VStack(alignment: .leading, spacing: p.retainer == nil ? 4 : 6) {
                    ChangeBlock(p: p, now: entry.date, compact: p.retainer == nil)
                    WearLine(p: p)
                        .lineLimit(1).minimumScaleFactor(0.75)
                    if p.retainer == nil {
                        ToggleButton(out: p.out != nil)
                            .controlSize(.small)
                            .layoutPriority(1)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Image(systemName: "mouth").foregroundStyle(green)
                Text(L("Öppna Brace Yourself och lägg in ditt schema.", "Open Brace Yourself and enter your schedule.")).font(.caption).foregroundStyle(.white)
            }
        }
    }
}

struct BraceHomeWidget: Widget {
    let kind = "BraceYourselfWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Provider()) { entry in
            BraceWidgetView(entry: entry)
        }
        .configurationDisplayName("Brace Yourself")
        .description("Skenan du har nu, nästa byte och tiden skenan är ute.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - Tid ute (Live Activity)

private struct PauseActions: View {
    let since: Date
    var body: some View {
        HStack(spacing: 10) {
            Button(intent: ExtendPauseIntent(since: since)) {
                Text("+5 min").monospacedDigit()
            }
            .tint(green.opacity(0.18))
            .foregroundStyle(green)
            Button(intent: PutInIntent()) {
                Label(L("Sätt i skenan","Put aligner back"), systemImage: "checkmark")
                    .frame(maxWidth: .infinity)
            }
            .tint(green)
            .foregroundStyle(bg)
        }
        .font(.subheadline.weight(.semibold))
    }
}

struct WearLockView: View {
    let context: ActivityViewContext<WearActivityAttributes>
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(L("Skenan är ute", "The aligner is out")).font(.headline).foregroundStyle(.white)
                    Text(context.isStale ? L("Pausen är slut", "Break finished") :
                        L("Sätt i den senast \(clock.string(from: context.state.limit))", "Put it in by \(clock.string(from: context.state.limit))"))
                        .font(.caption).foregroundStyle(muted)
                }
                Spacer()
                Text(timerInterval: context.state.since...context.state.limit, countsDown: true)
                    .font(.system(size: 30, weight: .semibold)).monospacedDigit()
                    .foregroundStyle(green).multilineTextAlignment(.trailing).frame(maxWidth: 130)
            }
            if let end = context.state.budgetEnd {
                HStack {
                    Text(L("Paustid kvar idag", "Break time left today"))
                    Spacer()
                    Text(timerInterval:context.state.since...max(context.state.since,end),countsDown:true)
                        .monospacedDigit().multilineTextAlignment(.trailing)
                }.font(.caption).foregroundStyle(green)
            }
            if context.state.clean == true {
                Text(L("Kom ihåg att rengöra skenorna","Remember to clean your aligners")).font(.caption).foregroundStyle(.white)
            }
            ProgressView(timerInterval: context.state.since...context.state.limit, countsDown: true) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .tint(green)
            PauseActions(since: context.state.since)
        }
        .padding(16)
    }
}

struct WearLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WearActivityAttributes.self) { context in
            WearLockView(context: context)
                .activityBackgroundTint(bg)
                .activitySystemActionForegroundColor(green)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.isStale ? L("Pausen är slut", "Break finished") : L("Paus kvar", "Break left"), systemImage: "timer")
                        .foregroundStyle(green).font(.subheadline.weight(.semibold))
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(timerInterval: context.state.since...context.state.limit, countsDown: true).monospacedDigit().foregroundStyle(green)
                        .multilineTextAlignment(.trailing).frame(maxWidth: 90)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 8) {
                        ProgressView(timerInterval: context.state.since...context.state.limit, countsDown: true) {
                            EmptyView()
                        } currentValueLabel: {
                            EmptyView()
                        }
                        .tint(green)
                        PauseActions(since: context.state.since)
                    }
                }
            } compactLeading: {
                Image(systemName: "timer").foregroundStyle(green)
            } compactTrailing: {
                Text(timerInterval: context.state.since...context.state.limit, countsDown: true).monospacedDigit().foregroundStyle(green).minimumScaleFactor(0.65).frame(maxWidth: 60)
            } minimal: {
                Image(systemName: "timer").foregroundStyle(green)
            }
        }
    }
}

@main
struct BraceWidgets: WidgetBundle {
    var body: some Widget {
        BraceHomeWidget()
        WearLiveActivity()
    }
}
