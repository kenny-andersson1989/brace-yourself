// Siri och Genvägar: "Ta ut skenan i Brace Yourself" och "Sätt i skenan i Brace Yourself".
// Knapparna finns också i appen Genvägar och kan läggas på Åtgärdsknappen. Själva knapparna finns i WearShared.swift.
import AppIntents

@available(iOS 17.0, *)
struct BraceShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: TakeOutIntent(),
                    phrases: ["Ta ut skenan i \(.applicationName)", "Ta ut skenan med \(.applicationName)"],
                    shortTitle: "Ta ut skenan",
                    systemImageName: "timer")
        AppShortcut(intent: PutInIntent(),
                    phrases: ["Sätt i skenan i \(.applicationName)", "Sätt i skenan med \(.applicationName)"],
                    shortTitle: "Sätt i skenan",
                    systemImageName: "checkmark.circle")
    }
}
