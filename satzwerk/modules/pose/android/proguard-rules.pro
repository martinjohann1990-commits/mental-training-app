# MediaPipe ruft Java-Klassen aus nativem Code über ihren Namen auf und liest
# Protobuf-Felder per Reflection. Verkleinern/Umbenennen führt sonst erst zur Laufzeit zu Fehlern.
-keep class com.google.mediapipe.** { *; }
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { *; }
# Die Protokollausgabe von MediaPipe sucht ihre Plattformklasse per Namen.
-keep class com.google.common.flogger.** { *; }

# Nur beim Übersetzen von MediaPipe gebraucht, in der App nicht enthalten.
-dontwarn com.google.mediapipe.**
-dontwarn com.google.auto.value.**
-dontwarn autovalue.shaded.**
-dontwarn javax.lang.model.**
-dontwarn javax.annotation.processing.**
-dontwarn javax.tools.**
