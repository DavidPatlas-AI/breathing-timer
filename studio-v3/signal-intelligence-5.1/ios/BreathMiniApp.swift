// Draft app target, iOS 18+. Requires Xcode project and physical device verification.
import SwiftUI
import SceneKit

@main struct BreathMiniApp: App {
    var body: some Scene { WindowGroup { MiniLungsView() } }
}

struct MiniLungsView: View {
    @State private var expansion: CGFloat = 0.25
    @State private var label = "מצב טבעי · המחשה"
    var body: some View {
        VStack(spacing: 18) {
            Text("BREATH MINI").font(.headline).tracking(4)
            LungsScene(expansion: expansion).frame(height: 300)
                .accessibilityLabel("המחשת ריאות תלת־ממדית לפי סימון ידני")
            Text(label).font(.title3)
            HStack {
                Button("שאיפה") { expansion = 1; label = "שאיפה מסומנת" }
                Button("נשיפה") { expansion = 0; label = "נשיפה מסומנת" }
            }.buttonStyle(.borderedProminent)
            Button("עצור") { expansion = 0.25; label = "מצב טבעי · המחשה" }
            Text("סימון ידני בלבד. אין מדידה או הקלטה. לא מודל אנטומי מאומת.")
                .font(.footnote).multilineTextAlignment(.center)
        }.padding().preferredColorScheme(.dark)
    }
}

struct LungsScene: UIViewRepresentable {
    let expansion: CGFloat
    func makeUIView(context: Context) -> SCNView {
        let view = SCNView(), scene = SCNScene()
        view.scene = scene; view.backgroundColor = UIColor(red: 0.03, green: 0.12, blue: 0.15, alpha: 1)
        view.allowsCameraControl = true; view.autoenablesDefaultLighting = true
        let camera = SCNNode(); camera.camera = SCNCamera(); camera.position = SCNVector3(0, 0, 6)
        scene.rootNode.addChildNode(camera); view.pointOfView = camera
        for side: Float in [-1, 1] {
            let shape = SCNSphere(radius: 0.85); shape.segmentCount = 48
            shape.firstMaterial?.diffuse.contents = UIColor(red: 0.28, green: 0.78, blue: 0.68, alpha: 1)
            let node = SCNNode(geometry: shape); node.name = "lung"; node.position = SCNVector3(side * 0.89, 0, 0)
            node.scale = SCNVector3(0.9, 1.4, 0.68); scene.rootNode.addChildNode(node)
        }
        return view
    }
    func updateUIView(_ view: SCNView, context: Context) {
        let x = Float(min(1,max(0,expansion)))
        SCNTransaction.begin(); SCNTransaction.animationDuration = 0.7
        for node in view.scene?.rootNode.childNodes ?? [] where node.name == "lung" {
            node.scale = SCNVector3(0.9 + 0.13*x, 1.4 + 0.14*x, 0.68 + 0.10*x)
        }
        SCNTransaction.commit()
    }
}
