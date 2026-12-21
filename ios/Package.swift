// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Neewhonor",
    platforms: [.iOS(.v17)],
    products: [.library(name: "Neewhonor", targets: ["Neewhonor"])],
    targets: [.target(name: "Neewhonor")]
)
