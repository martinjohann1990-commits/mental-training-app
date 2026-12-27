package app.satzwerk.wear.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material3.EdgeButton
import androidx.wear.compose.material3.EdgeButtonSize
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Picker
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.rememberPickerState
import app.satzwerk.wear.R
import app.satzwerk.wear.model.Exercise
import app.satzwerk.wear.model.Field
import app.satzwerk.wear.model.WorkoutSet
import app.satzwerk.wear.model.choiceIndex
import app.satzwerk.wear.model.choices
import app.satzwerk.wear.model.defaultValue
import app.satzwerk.wear.model.effective
import app.satzwerk.wear.model.unitLabel
import app.satzwerk.wear.model.valueText

/** Einstellrad für einen Wert – mit der Krone oder dem Finger. */
@Composable
fun EditScreen(ex: Exercise, set: WorkoutSet, field: Field, unit: String, onSave: (Double?) -> Unit) {
  // Ohne bisherigen Wert bei etwas Üblichem beginnen statt bei 0.
  val start = remember(set.key, field) { set.effective(field) ?: ex.defaultValue(field) }
  val choices = remember(set.key, field) { ex.choices(field, start) }
  val state = rememberPickerState(initialNumberOfOptions = choices.size, initiallySelectedIndex = choiceIndex(choices, start), shouldRepeatOptions = false)
  val label = ex.unitLabel(field, unit)
  EdgeLayout(
    edgeButton = {
      EdgeButton(onClick = { onSave(choices[state.selectedOptionIndex]) }, buttonSize = EdgeButtonSize.Small) {
        Icon(painterResource(R.drawable.ic_check), contentDescription = "Übernehmen")
      }
    }
  ) {
    Column(
      Modifier.fillMaxSize().padding(top = TIME_SPACE, start = 24.dp, end = 24.dp),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.Center
    ) {
      Text(label, style = MaterialTheme.typography.labelLarge, color = Accent)
      Text(ex.name, style = MaterialTheme.typography.bodyExtraSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
      Picker(
        state = state,
        contentDescription = { "$label ${valueText(field, choices[state.selectedOptionIndex], unit)}" },
        modifier = Modifier.fillMaxWidth().weight(1f)
      ) { i ->
        val selected = i == state.selectedOptionIndex
        Text(
          valueText(field, choices[i], unit),
          fontSize = if (selected) 34.sp else 22.sp,
          fontWeight = FontWeight.Bold,
          color = if (selected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
          maxLines = 1
        )
      }
    }
  }
}
