package app.satzwerk.wear.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import app.satzwerk.wear.data.WatchUi
import app.satzwerk.wear.model.Field
import app.satzwerk.wear.model.SetRef
import app.satzwerk.wear.model.Workout
import app.satzwerk.wear.model.effective
import app.satzwerk.wear.model.exercise
import app.satzwerk.wear.model.fieldsFor
import app.satzwerk.wear.model.find
import app.satzwerk.wear.model.firstOpenSet
import app.satzwerk.wear.model.nextOpenSet

interface Actions {
  fun start(routineId: String)
  fun refresh()
  /** false = Werte fehlen. */
  fun complete(ref: SetRef): Boolean
  fun reopen(ref: SetRef)
  fun change(ref: SetRef, field: Field, value: Double?)
  fun addSet(exKey: String)
  fun adjustRest(seconds: Int)
  fun skipRest()
  fun saveWorkout()
  fun discardWorkout()
}

/** So lange darf eine Änderung unterwegs sein, bevor die Uhr darauf hinweist. */
private const val WAIT_HINT_MS = 20_000

@Composable
fun SatzwerkUi(ui: WatchUi, notice: String?, actions: Actions) = SatzwerkTheme {
  AppScaffold {
    val nav = rememberSwipeDismissableNavController()
    // Die Navigation behält ihre Inhalte: Sie müssen den Stand als State lesen, sonst zeigen sie den vom Start der App.
    val latest = rememberUpdatedState(ui)
    val latestNotice = rememberUpdatedState(notice)
    // Selbst ausgewählter Satz; sonst ist der nächste offene dran.
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    // Pause weggetippt, um den nächsten Satz zu sehen.
    var hiddenRest by rememberSaveable { mutableLongStateOf(0L) }

    fun choose(ref: SetRef?) {
      chosen = ref?.let { "${it.ex}\n${it.set}" }
    }

    // Workout beendet oder ein anderes gestartet: von vorn beginnen.
    LaunchedEffect(ui.workout?.id) {
      choose(null)
      nav.popBackStack("main", false)
    }

    SwipeDismissableNavHost(nav, startDestination = "main") {
      composable("main") {
        val ui = latest.value
        val workout = ui.workout
        if (workout == null) {
          HomeScreen(ui.routines, latestNotice.value, actions::start, actions::refresh)
          return@composable
        }
        val rest = workout.rest
        val now = currentTime(rest != null)
        val left = if (rest == null) 0 else ((rest.endsAt - now + 999) / 1000).toInt()
        val ref = chosen?.split("\n")?.let { SetRef(it[0], it[1]) }?.takeIf { workout.find(it) != null } ?: workout.firstOpenSet()
        val current = ref?.let(workout::find)
        when {
          rest != null && left > 0 && hiddenRest != rest.endsAt ->
            RestScreen(rest, now, current, ui.unit, actions::adjustRest, actions::skipRest, onShowSet = { hiddenRest = rest.endsAt })
          current == null -> AllDoneScreen(workout, { nav.navigate("overview") }, { nav.navigate("finish") })
          else -> {
            val (ex, set) = current
            SetScreen(
              workout, ex, set, ui.unit, maxOf(0, left),
              onOverview = { nav.navigate("overview") },
              onEdit = { nav.navigate("edit/${ex.key}/${set.key}/${it.name}") },
              onDone = {
                if (actions.complete(ref)) {
                  choose(workout.nextAfter(ref))
                } else {
                  val missing = fieldsFor(ex.logging).first { it != Field.WEIGHT && (set.effective(it) ?: 0.0) <= 0 }
                  nav.navigate("edit/${ex.key}/${set.key}/${missing.name}")
                }
              },
              onReopen = { actions.reopen(ref) },
              onShowRest = { hiddenRest = 0 }
            )
          }
        }
      }
      composable("overview") {
        val ui = latest.value
        val workout = ui.workout
        if (workout == null) return@composable
        val now = currentTime(ui.pending > 0)
        val waiting = ui.pendingSince?.let { now - it > WAIT_HINT_MS } == true
        val current = (chosen?.substringBefore("\n") ?: workout.firstOpenSet()?.ex)
        OverviewScreen(workout, current, waiting, { nav.navigate("exercise/${it.key}") }, { nav.navigate("finish") })
      }
      composable("exercise/{ex}") { entry ->
        val ui = latest.value
        val workout = ui.workout
        val ex = workout?.exercise(entry.arguments?.getString("ex") ?: "") ?: return@composable
        ExerciseScreen(ex, ui.unit, onSet = {
          choose(SetRef(ex.key, it.key))
          workout.rest?.let { r -> hiddenRest = r.endsAt }
          nav.popBackStack("main", false)
        }, onAdd = { actions.addSet(ex.key) })
      }
      composable("edit/{ex}/{set}/{field}") { entry ->
        val ui = latest.value
        val workout = ui.workout
        val args = entry.arguments ?: return@composable
        val ref = SetRef(args.getString("ex") ?: "", args.getString("set") ?: "")
        val (ex, set) = workout?.find(ref) ?: return@composable
        val field = Field.valueOf(args.getString("field") ?: "REPS")
        EditScreen(ex, set, field, ui.unit) { value ->
          actions.change(ref, field, value)
          nav.popBackStack()
        }
      }
      composable("finish") {
        val ui = latest.value
        val workout = ui.workout
        if (workout == null) return@composable
        FinishScreen(workout, currentTime(true), ui.unit, actions::saveWorkout, { nav.popBackStack() }, actions::discardWorkout)
      }
    }
  }
}

/** Nächster Satz, nachdem `done` abgehakt ist (`this` ist der Stand davor). */
private fun Workout.nextAfter(done: SetRef): SetRef? = copy(
  exercises = exercises.map { e -> if (e.key != done.ex) e else e.copy(sets = e.sets.map { if (it.key == done.set) it.copy(done = true) else it }) }
).nextOpenSet(done)
