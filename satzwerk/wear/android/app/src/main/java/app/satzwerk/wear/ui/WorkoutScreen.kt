package app.satzwerk.wear.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.CompactButton
import androidx.wear.compose.material3.EdgeButton
import androidx.wear.compose.material3.EdgeButtonSize
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.FilledIconButton
import androidx.wear.compose.material3.FilledTonalIconButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ProgressIndicatorDefaults
import androidx.wear.compose.material3.Text
import app.satzwerk.wear.R
import app.satzwerk.wear.model.Exercise
import app.satzwerk.wear.model.Field
import app.satzwerk.wear.model.Rest
import app.satzwerk.wear.model.Workout
import app.satzwerk.wear.model.WorkoutSet
import app.satzwerk.wear.model.clock
import app.satzwerk.wear.model.describe
import app.satzwerk.wear.model.effective
import app.satzwerk.wear.model.fieldsFor
import app.satzwerk.wear.model.summary
import app.satzwerk.wear.model.unitLabel
import app.satzwerk.wear.model.valueText
import kotlinx.coroutines.delay
import kotlin.math.ceil

/** Uhrzeit in ms, solange `active` mehrmals pro Sekunde aktualisiert. */
@Composable
fun currentTime(active: Boolean): Long {
  val now by produceState(System.currentTimeMillis(), active) {
    while (active) {
      value = System.currentTimeMillis()
      delay(200)
    }
  }
  return now
}

fun setLabel(ex: Exercise, set: WorkoutSet): String {
  val same = ex.sets.filter { (it.type == "warmup") == (set.type == "warmup") }
  val name = when (set.type) {
    "warmup" -> "Aufwärmen"
    "drop" -> "Dropsatz"
    "failure" -> "Bis Versagen"
    else -> "Satz"
  }
  return "$name ${same.indexOfFirst { it.key == set.key } + 1}/${same.size}"
}

/** Platz für die Uhrzeit am oberen Rand. */
val TIME_SPACE = 24.dp

/** 41-mm-Uhr: Nebensächliches weglassen, damit nichts abgeschnitten wird. */
@Composable
private fun smallScreen() = LocalConfiguration.current.screenHeightDp < 210

/** Inhalt oben, Knopf am unteren Rand – füllt den Bildschirm ohne Scrollen. */
@Composable
fun EdgeLayout(edgeButton: @Composable () -> Unit, content: @Composable () -> Unit) {
  Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
    Box(Modifier.weight(1f)) { content() }
    edgeButton()
  }
}

/** Der aktuelle Satz: Werte antippen zum Ändern, großer Knopf zum Abhaken. */
@Composable
fun SetScreen(
  workout: Workout,
  ex: Exercise,
  set: WorkoutSet,
  unit: String,
  restLeft: Int,
  onOverview: () -> Unit,
  onEdit: (Field) -> Unit,
  onDone: () -> Unit,
  onReopen: () -> Unit,
  onShowRest: () -> Unit
) {
  val s = workout.summary()
  val done by rememberUpdatedState(if (s.total == 0) 0f else s.done.toFloat() / s.total)
  val small = smallScreen()
  Box(Modifier.fillMaxSize()) {
    CircularProgressIndicator(
      progress = { done },
      modifier = Modifier.fillMaxSize().padding(2.dp).semantics { contentDescription = "${s.done} von ${s.total} Sätzen geschafft" },
      strokeWidth = 4.dp,
      colors = ProgressIndicatorDefaults.colors(indicatorColor = Success)
    )
    EdgeLayout(
      edgeButton = {
        if (set.done) {
          EdgeButton(onClick = onReopen, buttonSize = EdgeButtonSize.Small, colors = ButtonDefaults.filledTonalButtonColors()) {
            Icon(painterResource(R.drawable.ic_undo), contentDescription = "Satz wieder öffnen")
          }
        } else {
          EdgeButton(onClick = onDone, buttonSize = EdgeButtonSize.Small) {
            Icon(painterResource(R.drawable.ic_check), contentDescription = "Satz abhaken")
          }
        }
      }
    ) {
      Column(
        Modifier.fillMaxSize().padding(top = TIME_SPACE, start = 14.dp, end = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically)
      ) {
        if (restLeft > 0) {
          Text(
            "Pause ${clock(restLeft.toDouble())}",
            Modifier.clip(RoundedCornerShape(50)).clickable(role = Role.Button, onClick = onShowRest).padding(horizontal = 10.dp, vertical = 2.dp),
            style = MaterialTheme.typography.labelMedium,
            color = Accent
          )
        } else {
          Text(
            when {
              set.done -> "${setLabel(ex, set)} · erledigt"
              small && ex.interval != null && ex.intervalText != null -> "Timer am Handy"
              else -> setLabel(ex, set)
            },
            style = MaterialTheme.typography.labelMedium,
            color = if (set.done) Success else MaterialTheme.colorScheme.onSurfaceVariant
          )
        }
        Text(
          ex.name,
          Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable(role = Role.Button, onClickLabel = "Alle Übungen", onClick = onOverview)
            .padding(horizontal = 6.dp, vertical = 1.dp),
          style = if (small && ex.name.length > 18) MaterialTheme.typography.titleSmall else MaterialTheme.typography.titleMedium,
          textAlign = TextAlign.Center,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis
        )
        val fields = fieldsFor(ex.logging)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
          fields.forEach { f -> ValueBox(ex, set, f, unit, fields.size > 2, small, Modifier.weight(1f)) { onEdit(f) } }
        }
        val hint = ex.intervalText?.let { "$it – Timer am Handy" } ?: ex.note.ifBlank { null }
        if (hint != null && !small) {
          Text(hint, style = MaterialTheme.typography.bodyExtraSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
      }
    }
  }
}

@Composable
private fun ValueBox(ex: Exercise, set: WorkoutSet, f: Field, unit: String, narrow: Boolean, small: Boolean, modifier: Modifier, onClick: () -> Unit) {
  val label = ex.unitLabel(f, unit)
  val text = valueText(f, set.effective(f), unit)
  Column(
    modifier
      .heightIn(min = 48.dp)
      .clip(RoundedCornerShape(16.dp))
      .background(MaterialTheme.colorScheme.surfaceContainer)
      .clickable(role = Role.Button, onClick = onClick)
      .semantics(mergeDescendants = true) { contentDescription = "$label ändern" }
      .padding(vertical = if (small) 2.dp else 5.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.Center
  ) {
    Text(
      text,
      fontSize = if (narrow || text.length > 5) 17.sp else 23.sp,
      fontWeight = FontWeight.Bold,
      maxLines = 1,
      // Noch nicht eingetragen, kommt vom letzten Mal.
      color = if (ex.isSuggestion(set, f)) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    )
    Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
  }
}

private fun Exercise.isSuggestion(set: WorkoutSet, f: Field) = when (f) {
  Field.WEIGHT -> set.weight
  Field.REPS -> set.reps
  Field.REPS_RIGHT -> set.repsRight
  Field.DURATION -> set.duration
  Field.DISTANCE -> set.distance
} == null

/** Pause: Restzeit groß, Ring läuft mit, darunter der nächste Satz. */
@Composable
fun RestScreen(rest: Rest, now: Long, next: Pair<Exercise, WorkoutSet>?, unit: String, onAdjust: (Int) -> Unit, onSkip: () -> Unit, onShowSet: () -> Unit) {
  val left = maxOf(0.0, (rest.endsAt - now) / 1000.0)
  // Der Ring merkt sich die erste Berechnung – den laufenden Wert muss er deshalb aus einem State lesen.
  val share by rememberUpdatedState((left / maxOf(1.0, rest.total)).toFloat().coerceIn(0f, 1f))
  val small = smallScreen()
  Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
    CircularProgressIndicator(
      progress = { share },
      modifier = Modifier.fillMaxSize().padding(2.dp),
      strokeWidth = 8.dp
    )
    Column(
      Modifier.fillMaxSize().padding(start = 18.dp, end = 18.dp, top = if (small) 20.dp else 16.dp, bottom = 12.dp),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically)
    ) {
      if (!small) Text("Pause", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
      Text(clock(ceil(left)), fontSize = if (small) 36.sp else 40.sp, fontWeight = FontWeight.Bold, maxLines = 1)
      if (next != null) {
        val (ex, set) = next
        Column(
          Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClickLabel = "Nächsten Satz zeigen", onClick = onShowSet).padding(horizontal = 6.dp, vertical = 2.dp),
          horizontalAlignment = Alignment.CenterHorizontally
        ) {
          Text(ex.name, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
          Text(ex.describe(set, unit), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        }
      }
      // 48 dp ist die empfohlene Mindestgröße; auf der kleinen Uhr passen sonst keine drei nebeneinander.
      val button = if (small) 46.dp else 52.dp
      Row(horizontalArrangement = Arrangement.spacedBy(if (small) 4.dp else 6.dp), verticalAlignment = Alignment.CenterVertically) {
        FilledTonalIconButton(onClick = { onAdjust(-15) }, Modifier.size(button)) { Text("−15", Modifier.semantics { contentDescription = "15 Sekunden weniger" }) }
        FilledIconButton(onClick = onSkip, Modifier.size(button)) { Icon(painterResource(R.drawable.ic_skip), contentDescription = "Pause überspringen") }
        FilledTonalIconButton(onClick = { onAdjust(15) }, Modifier.size(button)) { Text("+15", Modifier.semantics { contentDescription = "15 Sekunden mehr" }) }
      }
    }
  }
}

/** Alle Sätze abgehakt. */
@Composable
fun AllDoneScreen(workout: Workout, onOverview: () -> Unit, onFinish: () -> Unit) {
  val s = workout.summary()
  EdgeLayout(
    edgeButton = { EdgeButton(onClick = onFinish, buttonSize = EdgeButtonSize.Medium) { Text("Beenden") } }
  ) {
    Column(
      Modifier.fillMaxSize().padding(top = TIME_SPACE),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically)
    ) {
      Text(if (s.total == 0) "Keine Sätze" else "Alles geschafft!", style = MaterialTheme.typography.titleLarge, color = Success)
      Text("${s.done} ${if (s.done == 1) "Satz" else "Sätze"}", color = MaterialTheme.colorScheme.onSurfaceVariant)
      CompactButton(onClick = onOverview, colors = ButtonDefaults.filledTonalButtonColors()) { Text("Übungen") }
    }
  }
}
