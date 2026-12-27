package app.satzwerk.wear.ui

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.itemsIndexed
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.CompactButton
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import app.satzwerk.wear.R
import app.satzwerk.wear.model.Exercise
import app.satzwerk.wear.model.Workout
import app.satzwerk.wear.model.WorkoutSet
import app.satzwerk.wear.model.describe
import app.satzwerk.wear.model.displayWeight
import app.satzwerk.wear.model.number
import app.satzwerk.wear.model.summary
import kotlin.math.max
import kotlin.math.roundToLong

@Composable
fun OverviewScreen(workout: Workout, current: String?, waiting: Boolean, onExercise: (Exercise) -> Unit, onFinish: () -> Unit) {
  val list = rememberTransformingLazyColumnState()
  ScreenScaffold(scrollState = list) { padding ->
    TransformingLazyColumn(state = list, contentPadding = padding) {
      item { ListHeader { Text(workout.name, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center) } }
      if (waiting) item { Hint("Warte aufs Handy. Öffne dort Satzwerk, falls das so bleibt – hier geht nichts verloren.") }
      items(workout.exercises, key = { it.key }) { ex ->
        val done = ex.sets.count { it.done }
        val complete = done == ex.sets.size
        Button(
          onClick = { onExercise(ex) },
          modifier = Modifier.fillMaxWidth(),
          colors = if (ex.key == current) ButtonDefaults.buttonColors() else ButtonDefaults.filledTonalButtonColors(),
          icon = if (complete) ({ Icon(painterResource(R.drawable.ic_check), contentDescription = "fertig") }) else null,
          secondaryLabel = { Text("$done/${ex.sets.size} Sätze${if (ex.group != null) " · Supersatz" else ""}") }
        ) { Text(ex.name, maxLines = 2, overflow = TextOverflow.Ellipsis) }
      }
      item {
        Button(
          onClick = onFinish,
          modifier = Modifier.fillMaxWidth(),
          colors = ButtonDefaults.outlinedButtonColors(),
          icon = { Icon(painterResource(R.drawable.ic_flag), contentDescription = null) }
        ) { Text("Workout beenden") }
      }
    }
  }
}

@Composable
fun ExerciseScreen(ex: Exercise, unit: String, onSet: (WorkoutSet) -> Unit, onAdd: () -> Unit) {
  val list = rememberTransformingLazyColumnState()
  ScreenScaffold(scrollState = list) { padding ->
    TransformingLazyColumn(state = list, contentPadding = padding) {
      item { ListHeader { Text(ex.name, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center) } }
      itemsIndexed(ex.sets, key = { _, s -> s.key }) { _, s ->
        Button(
          onClick = { onSet(s) },
          modifier = Modifier.fillMaxWidth(),
          colors = ButtonDefaults.filledTonalButtonColors(),
          icon = if (s.done) ({ Icon(painterResource(R.drawable.ic_check), contentDescription = "erledigt", tint = Success) }) else null,
          secondaryLabel = { Text(setLabel(ex, s)) }
        ) { Text(ex.describe(s, unit), maxLines = 1) }
      }
      item {
        CompactButton(
          onClick = onAdd,
          colors = ButtonDefaults.outlinedButtonColors(),
          icon = { Icon(painterResource(R.drawable.ic_add), contentDescription = null) }
        ) { Text("Satz") }
      }
    }
  }
}

/** Abschluss: speichern, weitermachen oder verwerfen. */
@Composable
fun FinishScreen(workout: Workout, now: Long, unit: String, onSave: () -> Unit, onContinue: () -> Unit, onDiscard: () -> Unit) {
  val s = workout.summary()
  val open = s.total - s.done
  val list = rememberTransformingLazyColumnState()
  ScreenScaffold(scrollState = list) { padding ->
    TransformingLazyColumn(state = list, contentPadding = padding) {
      item { ListHeader { Text(if (s.done == 0) "Verwerfen?" else "Beenden?") } }
      item {
        val minutes = max(1, ((now - workout.id) / 60_000.0).roundToLong())
        Text(
          if (s.done == 0) "Noch kein Satz abgehakt." else "$minutes min · ${s.done} ${if (s.done == 1) "Satz" else "Sätze"}\n${number(displayWeight(s.volume, unit).roundToLong().toDouble())} $unit bewegt",
          modifier = Modifier.fillMaxWidth(),
          textAlign = TextAlign.Center,
          style = MaterialTheme.typography.bodyMedium
        )
      }
      if (s.done > 0 && open > 0) item { Hint(if (open == 1) "1 offener Satz wird nicht gespeichert." else "$open offene Sätze werden nicht gespeichert.") }
      if (s.done > 0) item { Button(onClick = onSave, modifier = Modifier.fillMaxWidth()) { Text("Speichern") } }
      item { FilledTonalButton(onClick = onContinue, modifier = Modifier.fillMaxWidth()) { Text("Weiter trainieren") } }
      item {
        Button(
          onClick = onDiscard,
          modifier = Modifier.fillMaxWidth(),
          colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
        ) { Text("Verwerfen") }
      }
    }
  }
}
