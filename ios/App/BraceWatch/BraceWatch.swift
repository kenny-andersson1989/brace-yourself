import SwiftUI
import WatchConnectivity

final class WatchModel:NSObject,ObservableObject,WCSessionDelegate {
    @Published var index=0
    @Published var total=0
    @Published var start=0.0
    @Published var pending=false
    @Published var offline=false
    @Published var english=Locale.preferredLanguages.first?.hasPrefix("sv") != true
    override init() {
        super.init()
        WCSession.default.delegate=self
        WCSession.default.activate()
    }
    func session(_ session:WCSession,activationDidCompleteWith activationState:WCSessionActivationState,error:Error?) {
        receive(session.receivedApplicationContext)
        DispatchQueue.main.async { self.send() }
    }
    func session(_ session:WCSession,didReceiveApplicationContext context:[String:Any]) { receive(context) }
    func receive(_ state:[String:Any]) {
        DispatchQueue.main.async {
            self.index=state["index"] as? Int ?? 0
            self.total=state["total"] as? Int ?? 0
            self.start=state["start"] as? Double ?? 0
            if let en=state["english"] as? Bool { self.english=en }
        }
    }
    func send(_ desired:Bool?=nil) {
        if pending { return }
        guard WCSession.default.activationState == .activated,WCSession.default.isReachable else { offline=true;return }
        pending=true
        var data:[String:Any]=["sync":true]
        if let desired=desired { data["out"]=desired }
        WCSession.default.sendMessage(data,replyHandler:{ result in
            self.receive(result)
            DispatchQueue.main.async { self.pending=false;self.offline=false }
        },errorHandler:{_ in
            DispatchQueue.main.async { self.pending=false;self.offline=true }
        })
    }
}

@main
struct BraceWatch:App {
    @StateObject private var model=WatchModel()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            ScrollView {
                VStack(spacing:8) {
                    if model.index>0 {
                        Text((model.english ? "Aligner " : "Skena ") + "\(model.index) / \(model.total)").font(.headline)
                        if model.start>0 {
                            Text(Date(timeIntervalSince1970:model.start/1000),style:.timer)
                                .font(.title2).monospacedDigit().foregroundStyle(.mint)
                        }
                        Button(model.start>0 ? (model.english ? "Put in" : "Sätt i") : (model.english ? "Take out" : "Ta ut")) {
                            model.send(model.start==0)
                        }.tint(.mint).disabled(model.pending)
                    } else { Text(model.english ? "Open Brace Yourself on iPhone" : "Öppna Brace Yourself på iPhone") }
                    if model.offline {
                        Text(model.english ? "Phone unavailable" : "Ingen kontakt med iPhone").font(.caption2)
                        Button(model.english ? "Refresh" : "Uppdatera"){model.send()}
                    }
                }
            }.onChange(of:phase){ value in if value == .active { model.send() } }
        }
    }
}
