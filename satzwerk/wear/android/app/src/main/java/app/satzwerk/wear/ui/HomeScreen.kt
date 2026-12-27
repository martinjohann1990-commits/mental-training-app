package app.satzwerk.wear.ui

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import app.satzwerk.wear.model.RoutineInfo

/** Kein laufendes Workout: Routine auswählen. */
@Composable
fun HomeScreen(routines: List<RoutineInfo>?, notice: String?, onStart: (String) -> Unit, onRetry: () -> Unit) {
  val list = rememberTransformingLazyColumnState()
  ScreenScaffold(scrollState = list) { padding ->
    TransformingLazyColumn(state = list, contentPadding = padding) {
      item { ListHeader { Text("Satzwerk", color = Accent) } }
      if (notice != null) item { Hint(notice) }
      if (routines.isNullOrEmpty()) {
        item {
          Hint(
            if (routines == null) "Öffne Satzwerk einmal auf dem Handy. Deine Routinen erscheinen dann hier."
            else "Noch keine Routinen. Lege am Handy eine an."
          )
        }
        item { Button(onClick = onRetry, modifier = Modifier.fillMaxWidth()) { Text("Erneut prüfen") } }
      } else {
        items(routines, key = { it.id }) { r ->
          FilledTonalButton(
            onClick = { onStart(r.id) },
            modifier = Modifier.fillMaxWidth(),
            secondaryLabel = { Text("${r.exercises} ${if (r.exercises == 1) "Übung" else "Übungen"} · ${r.sets} ${if (r.sets == 1) "Satz" else "Sätze"}") }
          ) { Text(r.name, maxLines = 2, overflow = TextOverflow.Ellipsis) }
        }
      }
    }
  }
}

@Composable
fun Hint(text: String) = Text(
  text,
  modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
  style = MaterialTheme.typography.bodySmall,
  color = MaterialTheme.colorScheme.onSurfaceVariant,
  textAlign = TextAlign.Center
)
