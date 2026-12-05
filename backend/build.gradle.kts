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
    implementation("io.quarkus:quarkus-rest-jackson")
    implementation("io.quarkus:quarkus-rest-client-jackson")
    implementation("io.quarkus:quarkus-cache")
    implementation("io.quarkus:quarkus-arc")
    implementation("io.quarkus:quarkus-smallrye-health")
    implementation("io.quarkiverse.quinoa:quarkus-quinoa:4.0.0")
    implementation("org.locationtech.jts:jts-core:1.20.0")
    testImplementation("io.quarkus:quarkus-junit")
    testImplementation("io.rest-assured:rest-assured")
    integrationTestImplementation("org.wiremock:wiremock-standalone:3.13.1")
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

val quarkusIntTest = tasks.named<Test>("quarkusIntTest") {
    environment("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")
    systemProperty("tourplaner.version", project.version.toString())
    useJUnitPlatform { excludeTags("handbook") }
}

tasks.register<Test>("handbookScreenshots") {
    group = "documentation"
    description = "Regenerates the handbook screenshots (needs internet)."
    testClassesDirs = quarkusIntTest.get().testClassesDirs
    classpath = quarkusIntTest.get().classpath
    useJUnitPlatform { includeTags("handbook") }
    dependsOn("quarkusBuild")
    outputs.upToDateWhen { false }
    environment("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")
    systemProperty("tourplaner.version", project.version.toString())
    systemProperty("handbook.imagesDir", file("../docs/handbook/images").path)
}

tasks.check {
    dependsOn(quarkusIntTest)
}

tasks.named("quarkusAppPartsBuild") {
    inputs.files(fileTree("../frontend") { exclude("node_modules/**", "dist/**") })
}
