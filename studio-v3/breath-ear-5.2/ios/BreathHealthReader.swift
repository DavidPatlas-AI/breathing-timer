import Foundation
import HealthKit

// Starter only: call from an explicit user action in the host app.
// Configure HealthKit capability and NSHealthShareUsageDescription in Xcode.
// No storage, background monitoring, clinical interpretation, or automatic guidance.
struct BreathHealthSample {
    let value: Double
    let date: Date
    let unit: String
}
final class BreathHealthReader {
    private let store = HKHealthStore()
    func requestReadAccess() async throws {
        guard HKHealthStore.isHealthDataAvailable() else { throw ReaderError.unavailable }
        let types = Set([HKQuantityType.quantityType(forIdentifier: .respiratoryRate), HKQuantityType.quantityType(forIdentifier: .heartRate)].compactMap { $0 })
        try await store.requestAuthorization(toShare: [], read: types)
        // Successful request does not establish that read access was granted.
    }
    func recent(_ identifier: HKQuantityTypeIdentifier) async throws -> [BreathHealthSample] {
        guard identifier == .respiratoryRate || identifier == .heartRate,
              let type = HKQuantityType.quantityType(forIdentifier: identifier) else { throw ReaderError.unavailable }
        let now = Date()
        let predicate = HKQuery.predicateForSamples(withStart: now.addingTimeInterval(-86400), end: now, options: .strictStartDate)
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: 50, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]) { _, samples, error in
                if let error { continuation.resume(throwing: error); return }
                let unit = HKUnit.count().unitDivided(by: .minute())
                let result = (samples as? [HKQuantitySample] ?? []).map { BreathHealthSample(value: $0.quantity.doubleValue(for: unit), date: $0.endDate, unit: "count/min") }
                continuation.resume(returning: result)
            }
            self.store.execute(query)
        }
    }
    enum ReaderError: Error { case unavailable }
}
