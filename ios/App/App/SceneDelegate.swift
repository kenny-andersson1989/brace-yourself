import UIKit
import LocalAuthentication
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = BridgeViewController()
        window?.makeKeyAndVisible()
        JournalLock.shared.attach(window)
        PhoneLink.shared.activate()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)

        // Appen startades från ett snabbval på appikonen.
        if let item = connectionOptions.shortcutItem { _ = QuickActions.handle(item) }
        QuickActions.update()
    }

    func sceneWillResignActive(_ scene: UIScene) { JournalLock.shared.cover() }
    func sceneDidEnterBackground(_ scene: UIScene) { JournalLock.shared.background() }
    func sceneDidBecomeActive(_ scene: UIScene) { JournalLock.shared.resume() }

    // Snabbval på appikonen medan appen redan körs i bakgrunden.
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(QuickActions.handle(shortcutItem))
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

final class JournalLock: NSObject {
    static let shared = JournalLock()
    private weak var window: UIWindow?
    private var coverView: UIView?
    private var locked = true
    private var evaluating = false
    private var generation = 0
    var enabled: Bool { UserDefaults.standard.bool(forKey:"brace.lock") }

    func attach(_ target: UIWindow?) { window = target; cover() }
    func cover() {
        guard enabled, coverView == nil, let root = window else { return }
        let view = UIView(frame:root.bounds)
        view.autoresizingMask = [.flexibleWidth,.flexibleHeight]
        view.backgroundColor = UIColor(red:0.03,green:0.08,blue:0.09,alpha:1)
        let button = UIButton(type:.system)
        button.setTitle(L("Lås upp Brace Yourself","Unlock Brace Yourself"), for:.normal)
        button.tintColor = .systemMint
        button.addTarget(self,action:#selector(unlock),for:.touchUpInside)
        button.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(button)
        NSLayoutConstraint.activate([button.centerXAnchor.constraint(equalTo:view.centerXAnchor),button.centerYAnchor.constraint(equalTo:view.centerYAnchor),button.heightAnchor.constraint(greaterThanOrEqualToConstant:48)])
        root.addSubview(view)
        coverView = view
    }
    func background() { generation += 1; locked = true; cover() }
    func resume() {
        if enabled && locked { cover(); unlock() }
        else { coverView?.removeFromSuperview(); coverView = nil }
    }
    private func verify(_ completion:@escaping (Bool)->Void) {
        guard !evaluating else { completion(false); return }
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication,error:nil) else { completion(false); return }
        evaluating = true
        let token = generation
        context.evaluatePolicy(.deviceOwnerAuthentication,localizedReason:L("Skydda din dagbok","Protect your diary")) { ok,_ in
            DispatchQueue.main.async {
                self.evaluating = false
                completion(ok && token == self.generation)
            }
        }
    }
    @objc private func unlock() {
        guard enabled, locked, !evaluating else { return }
        verify { ok in
            if ok { self.locked = false; self.resume() }
        }
    }
    func configure(_ value:Bool, completion:@escaping (Bool)->Void) {
        verify { ok in
            if ok {
                UserDefaults.standard.set(value,forKey:"brace.lock")
                self.locked = false
                self.resume()
            }
            completion(ok)
        }
    }
}
