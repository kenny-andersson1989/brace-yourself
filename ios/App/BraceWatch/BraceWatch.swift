import SwiftUI
import WatchConnectivity
import WatchKit

private struct Snapshot {
    var data: [String:Any] = [:]
    func number(_ key: String) -> Double { (data[key] as? NSNumber)?.doubleValue ?? 0 }
    var index: Int { Int(number("index")) }
    var total: Int { Int(number("total")) }
    var start: Double { number("start") }
    var paused: Bool { start > 0 }
    var treatmentPaused: Bool { data["treatmentPaused"] as? Bool ?? false }
    var retainer: String? { data["retainer"] as? String }
    var goal: Double { number("goal") }
    var english: Bool { data["english"] as? Bool ?? (Locale.preferredLanguages.first?.hasPrefix("sv") != true) }
    func tr(_ sv: String, _ en: String) -> String { english ? en : sv }
    var accent: Color {
        switch data["theme"] as? String {
        case "blue": return Color(red:0.57, green:0.84, blue:1)
        case "red": return Color(red:1, green:0.62, blue:0.59)
        case "beige": return Color(red:0.95, green:0.84, blue:0.65)
        case "lavender": return Color(red:0.8, green:0.71, blue:1)
        case "aurora": return Color(red:0.39, green:0.95, blue:0.87)
        default: return Color(red:0.47, green:0.94, blue:0.78)
        }
    }
    func date(_ key: String) -> Date? {
        guard let value = data[key] as? String, !value.isEmpty else { return nil }
        let f = DateFormatter()
        f.locale = Locale(identifier:"en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.date(from:value)
    }
    func change(_ now: Date) -> String {
        if treatmentPaused { return tr("Behandlingen är pausad", "Treatment paused") }
        guard let next = date("next") else { return tr("Sista skenan","Final aligner") }
        let cal = Calendar.current
        let n = cal.dateComponents([.day], from:cal.startOfDay(for:now), to:next).day ?? 0
        if n < 0 { return tr("Kontrollera byte","Check change") }
        if n == 0 { return tr("Byte idag","Change today") }
        if n == 1 { return tr("Byte imorgon","Change tomorrow") }
        return tr("Byte om \(n) dagar","Change in \(n) days")
    }
    var aligner: String { tr("Skena","Aligner") + " \(index)/\(total)" }
}

private final class WatchModel: NSObject, ObservableObject, WCSessionDelegate {
    @Published var state = Snapshot()
    @Published var pending = false
    @Published var offline = false
    override init() {
        super.init()
        WCSession.default.delegate = self
        WCSession.default.activate()
    }
    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        DispatchQueue.main.async {
            self.receive(session.receivedApplicationContext)
            self.send()
        }
    }
    func session(_ session: WCSession, didReceiveApplicationContext context: [String:Any]) {
        DispatchQueue.main.async { self.receive(context) }
    }
    func sessionReachabilityDidChange(_ session: WCSession) {
        DispatchQueue.main.async {
            if session.isReachable { self.send() } else { self.offline = true }
        }
    }
    private func receive(_ data: [String:Any]) {
        guard data["index"] != nil else { return }
        state = Snapshot(data:data)
    }
    func send(_ desired: Bool? = nil) {
        guard !pending else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isReachable else { offline = true; return }
        pending = true
        var message: [String:Any] = ["sync":true]
        if let desired {
            message["out"] = desired
            message["expected"] = state.start
        }
        session.sendMessage(message, replyHandler: { result in
            DispatchQueue.main.async {
                self.receive(result)
                self.pending = false
                self.offline = false
                if let desired, self.state.index > 0, self.state.paused == desired {
                    WKInterfaceDevice.current().play(desired ? .start : .stop)
                }
            }
        }, errorHandler: { _ in
            DispatchQueue.main.async { self.pending = false; self.offline = true }
        })
    }
}

private func hours(_ ms: Double) -> String {
    let minutes = Int(max(0,ms) / 60000)
    return String(format:"%02d:%02d", minutes / 60, minutes % 60)
}

private struct PulseRing: View {
    let fraction: Double
    let tint: Color
    let main: String
    let label: String
    @Environment(\.accessibilityReduceMotion) var reduceMotion
    @Environment(\.isLuminanceReduced) var dim
    @State private var glow = false
    var body: some View {
        GeometryReader { geo in
            let d = min(geo.size.width,geo.size.height)
            let width = d * 0.083
            let progress = min(1,max(0,fraction))
            ZStack {
                Circle().stroke(tint.opacity(0.18),lineWidth:width)
                Circle().trim(from:0,to:progress)
                    .stroke(AngularGradient(colors:[tint.opacity(0.62),tint,tint],center:.center),
                            style:StrokeStyle(lineWidth:width,lineCap:.round))
                    .rotationEffect(.degrees(-90))
                if progress > 0 {
                    Circle().fill(.white).frame(width:width,height:width)
                        .shadow(color:tint,radius:width * (glow && !dim && !reduceMotion ? 1.25 : 0.45))
                        .offset(y:-(d-width)/2).rotationEffect(.degrees(progress*360))
                }
                VStack(spacing:0) {
                    Text(main).font(.system(size:d*0.235,weight:.bold,design:.rounded)).monospacedDigit()
                    Text(label).font(.system(size:d*0.122,weight:.medium)).foregroundStyle(.secondary)
                }.frame(width:d*0.76).lineLimit(1).minimumScaleFactor(0.55)
            }.frame(width:d-width,height:d-width)
                .position(x:geo.size.width/2,y:geo.size.height/2)
        }.accessibilityElement(children:.combine)
        .onAppear {
            if !reduceMotion && !dim {
                withAnimation(.easeInOut(duration:1.6).repeatForever(autoreverses:true)) { glow = true }
            }
        }
    }
}

private struct Dashboard: View {
    @ObservedObject var model: WatchModel
    @State private var page = 0
    @Environment(\.isLuminanceReduced) var dim
    var s: Snapshot { model.state }
    var body: some View {
        Group {
            if let time = s.retainer {
                VStack(spacing: 8) {
                    Image(systemName: "moon").foregroundStyle(s.accent)
                    Text(s.tr("Retainer i natt", "Retainer tonight"))
                    Text(time).font(.title2.monospacedDigit())
                }
            } else if s.index == 0 || s.goal <= 0 {
                VStack {
                    Image(systemName:"iphone").foregroundStyle(s.accent)
                    Text(s.tr("Öppna Brace Yourself på iPhone","Open Brace Yourself on iPhone"))
                        .multilineTextAlignment(.center)
                    Button(s.tr("Uppdatera","Refresh")) { model.send() }.disabled(model.pending)
                }
            } else {
                TabView(selection:$page) {
                    TimelineView(.periodic(from:.now, by:s.paused && !dim ? 1 : 15)) { context in
                        timer(context.date)
                    }.tag(0)
                    journey.tag(1)
                    statistics.tag(2)
                }.tabViewStyle(.page(indexDisplayMode:.never))
            }
        }.background(Color.black)
        .onChange(of:s.paused) { _,_ in page = 0 }
    }
    private func timer(_ now: Date) -> some View {
        let stamp = now.timeIntervalSince1970*1000
        let midnight = Calendar.current.startOfDay(for:now).timeIntervalSince1970*1000
        let origin = s.number("day") == midnight ? s.number("origin") : midnight
        let worn = max(0,(s.paused ? s.start : stamp) - origin)
        let deadline = s.number("until")
        let countdown = deadline > s.start
        let delta = countdown ? deadline-stamp : stamp-s.start
        let seconds = Int(ceil(abs(delta)/1000))
        let clock = String(format:"%02d:%02d",seconds/60,seconds%60)
        let fraction = countdown ? delta/max(1,deadline-s.start) : 0
        let color: Color = s.paused && countdown && fraction <= 0.2 ? (delta <= 0 ? .red : .yellow) : s.accent
        let caption = !countdown ? s.tr("Paus","Break") : delta <= 0 ? s.tr("Över tid","Overdue") : s.tr("Kvar","Left")
        let goal = s.goal.formatted(.number.precision(.fractionLength(0...2)))
        return GeometryReader { geo in
            let h = geo.size.height
            VStack(spacing:2) {
                Text(s.aligner).foregroundStyle(s.accent).font(.caption.bold())
                PulseRing(fraction:s.paused ? fraction : worn/(s.goal*3600000),tint:color,
                          main:s.paused ? clock : hours(worn),label:s.paused ? caption : "/ \(goal) h")
                    .accessibilityLabel(s.paused ? caption : s.tr("Bärtid idag","Wear today"))
                    .accessibilityValue(s.paused ? clock : hours(worn))
                Text(model.offline ? s.tr("Ingen kontakt · Försök igen","Offline · Retry") :
                     s.paused ? s.tr("Bärtid ","Wear ") + hours(worn) : s.change(now))
                    .font(.caption2).foregroundStyle(model.offline ? Color.orange : Color.white)
                Button {
                    if model.offline { model.send() } else { model.send(!s.paused) }
                } label: {
                    Label(model.offline ? s.tr("Uppdatera","Refresh") :
                            s.paused ? s.tr("Sätt i","Resume") : s.tr("Pausa","Pause"),
                          systemImage:model.offline ? "arrow.clockwise" : s.paused ? "play.fill" : "pause.fill")
                        .font(.headline).foregroundStyle(.black)
                        .frame(maxWidth:.infinity).frame(height:max(36,h*0.22))
                        .background(color,in:Capsule())
                }.buttonStyle(.plain).disabled(model.pending).opacity(model.pending ? 0.55 : 1)
            }.lineLimit(1).minimumScaleFactor(0.65).frame(width:geo.size.width,height:h)
        }
    }
    private var journey: some View {
        ScrollView {
            VStack(spacing:7) {
                Text(s.tr("Min resa","My journey")).font(.headline).foregroundStyle(s.accent)
                Text(s.aligner).font(.title3.bold())
                ProgressView(value:Double(s.index),total:Double(max(s.index,s.total))).tint(s.accent)
                if s.treatmentPaused { Text(s.tr("Behandlingen är pausad", "Treatment paused")).font(.caption) }
                if let next = s.date("next") {
                    dateRow(s.tr("Nästa byte","Next change"),next)
                }
                if let end = s.date("finish") {
                    dateRow(s.tr("Beräknat slut","Estimated finish"),end)
                }
            }.padding(.horizontal,6)
        }
    }
    private func dateRow(_ title: String, _ date: Date) -> some View {
        VStack(spacing:1) {
            Text(title).font(.caption2).foregroundStyle(.secondary)
            Text(date,style:.date).font(.caption.bold())
                .environment(\.locale,Locale(identifier:s.english ? "en_GB" : "sv_SE"))
        }
    }
    private var statistics: some View {
        let week = s.data["week"] as? [Double] ?? []
        let days = week.filter { $0 >= 0 }
        let current = Calendar.current.isDateInToday(Date(timeIntervalSince1970:s.number("day")/1000))
        return ScrollView {
            VStack(spacing:6) {
                Text(s.tr("Senaste 7 dagarna","Last 7 days")).foregroundStyle(s.accent).font(.headline)
                if current, let best = days.max() {
                    HStack(alignment:.bottom, spacing:5) {
                        ForEach(week.indices,id:\.self) { i in
                            let value = week[i]
                            Capsule().fill(value < 0 ? Color.gray : s.accent.opacity(value >= s.goal*3600000 ? 1 : 0.5))
                                .frame(height:CGFloat(max(3,52*value/max(1,best))))
                                .accessibilityLabel(Date(timeIntervalSince1970:s.number("day")/1000)
                                    .addingTimeInterval(Double(i-7)*86400+43200).formatted(date:.abbreviated,time:.omitted))
                                .accessibilityValue(value < 0 ? "–" : hours(value))
                        }
                    }.frame(height:52)
                    Text(s.tr("Snitt ","Average ") + hours(days.reduce(0,+)/Double(days.count))).bold()
                    Text(s.tr("Bästa dag ","Best day ") + hours(best)).font(.caption)
                    Text(s.tr("Endast hela dagar","Full days only")).font(.caption2).foregroundStyle(.secondary)
                } else {
                    Text(current && !week.isEmpty ? s.tr("Visas efter en hel dag","Available after a full day") :
                         s.tr("Öppna appen på iPhone för ny statistik","Open the iPhone app to refresh"))
                        .font(.caption).multilineTextAlignment(.center)
                }
            }.padding(.horizontal,5)
        }
    }
}

@main
struct BraceWatch: App {
    @StateObject private var model = WatchModel()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            Dashboard(model:model)
                .onChange(of:phase) { _, value in if value == .active { model.send() } }
        }
    }
}
