// App target. Explicit launch only; no background sensing or playback.
import AppIntents

struct OpenBreathMiniIntent: AppIntent {
    static let title: LocalizedStringResource = "פתח ריאות חיות"
    static let description = IntentDescription("פותח את מסך Breath Mini לסימון ידני.")
    static let openAppWhenRun = true
    func perform() async throws -> some IntentResult { .result() }
}
struct BreathAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenBreathMiniIntent(), phrases: ["Open \(.applicationName)", "פתח את \(.applicationName)"], shortTitle: "Breath Mini", systemImageName: "lungs")
    }
}
