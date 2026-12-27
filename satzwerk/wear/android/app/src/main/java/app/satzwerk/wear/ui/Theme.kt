package app.satzwerk.wear.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.MaterialTheme

val Accent = Color(0xFFFF6B1A)
val Success = Color(0xFF3DD68C)

/** Farben wie in der Handy-App (src/theme/colors.ts), Hintergrund schwarz für OLED. */
private val colors = ColorScheme(
  primary = Accent,
  primaryDim = Color(0xFFE85A0C),
  primaryContainer = Color(0xFF3A2214),
  onPrimary = Color(0xFF140800),
  onPrimaryContainer = Color(0xFFFFD9C4),
  secondary = Success,
  secondaryDim = Color(0xFF2FB674),
  secondaryContainer = Color(0xFF12291F),
  onSecondary = Color(0xFF00210F),
  onSecondaryContainer = Color(0xFFBFF3D6),
  surfaceContainerLow = Color(0xFF15171B),
  surfaceContainer = Color(0xFF212429),
  surfaceContainerHigh = Color(0xFF2C3036),
  onSurface = Color(0xFFF4F5F6),
  onSurfaceVariant = Color(0xFFB4BAC1),
  background = Color.Black,
  onBackground = Color(0xFFF4F5F6),
  error = Color(0xFFFF5C5C),
  onError = Color(0xFF2A0000)
)

@Composable
fun SatzwerkTheme(content: @Composable () -> Unit) = MaterialTheme(colorScheme = colors, content = content)
