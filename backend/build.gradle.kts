plugins {
    java
    id("io.quarkus")
}

repositories {
    mavenCentral()
}

val quarkusPlatformGroupId = project.property("quarkusPlatformGroupId") as String
val quarkusPlatformArtifactId = project.property("quarkusPlatformArtifactId") as String
val quarkusPlatformVersion = project.property("quarkusPlatformVersion") as String

dependencies {
    implementation(enforcedPlatform("${quarkusPlatformGroupId}:${quarkusPlatformArtifactId}:${quarkusPlatformVersion}"))
    implementation("io.quarkus:quarkus-rest")
    implementation("io.quarkus:quarkus-arc")
    implementation("io.quarkus:quarkus-smallrye-health")
    implementation("io.quarkiverse.quinoa:quarkus-quinoa:4.0.0")
    testImplementation("io.quarkus:quarkus-junit")
    testImplementation("io.rest-assured:rest-assured")
    integrationTestImplementation("com.microsoft.playwright:playwright:1.65.1")
}

group = "ch.tourplaner"
version = "1.0.0-SNAPSHOT"

java {
    sourceCompatibility = JavaVersion.VERSION_25
    targetCompatibility = JavaVersion.VERSION_25
}

tasks.withType<JavaCompile> {
    options.encoding = "UTF-8"
    options.compilerArgs.add("-parameters")
}

sourceSets {
    named("integrationTest") {
        java.setSrcDirs(listOf("src/integration-test/java"))
        resources.setSrcDirs(listOf("src/integration-test/resources"))
    }
}

tasks.named<Test>("quarkusIntTest") {
    environment("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")
}

tasks.check {
    dependsOn(tasks.named("quarkusIntTest"))
}

tasks.named("quarkusAppPartsBuild") {
    inputs.files(fileTree("../frontend") { exclude("node_modules/**", "dist/**") })
}
