plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.aiartist.racer"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.aiartist.racer"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "0.3"
    }

    signingConfigs {
        create("racer") {
            storeFile = file("racer.keystore")
            storePassword = "racer2026"
            keyAlias = "racer"
            keyPassword = "racer2026"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("racer")
        }
        debug {
            signingConfig = signingConfigs.getByName("racer")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
    androidResources {
        noCompress += listOf("jpg", "woff2", "js")
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core:1.13.1")
}
