// Separate Widget Extension target. Static illustration, not live measurement.
import SwiftUI
import WidgetKit

struct MiniEntry: TimelineEntry { let date: Date }
struct MiniProvider: TimelineProvider {
    func placeholder(in context: Context) -> MiniEntry { MiniEntry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (MiniEntry) -> Void) { completion(MiniEntry(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MiniEntry>) -> Void) { completion(Timeline(entries: [MiniEntry(date: .now)], policy: .never)) }
}
struct MiniWidgetView: View {
    let entry: MiniEntry
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "lungs.fill").font(.system(size: 44)).foregroundStyle(.mint)
            Text("BREATH MINI").font(.caption.bold())
            Text("פתח לסימון נשימה").font(.caption2)
        }.containerBackground(for: .widget) { Color(red: 0.03, green: 0.12, blue: 0.15) }
        .widgetURL(URL(string: "breathmini://open"))
    }
}
@main struct BreathMiniWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "BreathMini", provider: MiniProvider()) { MiniWidgetView(entry: $0) }
            .configurationDisplayName("Breath Mini")
            .description("קיצור דרך לריאות החיות. תמונה סטטית, לא מדידה.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
