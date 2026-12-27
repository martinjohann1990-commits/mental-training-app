package app.satzwerk.wear.model

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.roundToLong

enum class Field { WEIGHT, REPS, REPS_RIGHT, DURATION, DISTANCE }

data class SetRef(val ex: String, val set: String)

fun fieldsFor(logging: String): List<Field> = when (logging) {
  "duration" -> listOf(Field.DURATION)
  "weight_duration_distance" -> listOf(Field.WEIGHT, Field.DISTANCE, Field.DURATION)
  "reps_per_side" -> listOf(Field.WEIGHT, Field.REPS, Field.REPS_RIGHT)
  else -> listOf(Field.WEIGHT, Field.REPS)
}

fun Values.get(f: Field): Double? = when (f) {
  Field.WEIGHT -> weight
  Field.REPS -> reps
  Field.REPS_RIGHT -> repsRight
  Field.DURATION -> duration
  Field.DISTANCE -> distance
}

fun Values.set(f: Field, v: Double?): Values = when (f) {
  Field.WEIGHT -> copy(weight = v)
  Field.REPS -> copy(reps = v)
  Field.REPS_RIGHT -> copy(repsRight = v)
  Field.DURATION -> copy(duration = v)
  Field.DISTANCE -> copy(distance = v)
}

/** Wert, der beim Abhaken zählt: eingetragen oder vom letzten Mal. */
fun WorkoutSet.effective(f: Field): Double? = values.get(f) ?: prev?.get(f)

fun Workout.exercise(key: String): Exercise? = exercises.find { it.key == key }

fun Workout.find(ref: SetRef): Pair<Exercise, WorkoutSet>? {
  val ex = exercise(ref.ex) ?: return null
  return ex.sets.find { it.key == ref.set }?.let { ex to it }
}

private fun Exercise.firstOpen(): WorkoutSet? = sets.find { !it.done }

/** Im Supersatz ist die Übung mit den wenigsten erledigten Sätzen dran, sonst einfach diese. */
private fun Workout.pickInGroup(ex: Exercise): Exercise =
  if (ex.group == null) ex
  else exercises.filter { it.group == ex.group && it.firstOpen() != null }.minByOrNull { e -> e.sets.count { it.done } } ?: ex

/** Nächster offener Satz von vorn. */
fun Workout.firstOpenSet(): SetRef? {
  val ex = pickInGroup(exercises.find { it.firstOpen() != null } ?: return null)
  return ex.firstOpen()?.let { SetRef(ex.key, it.key) }
}

/** Nächster offener Satz nach `done`: Supersatz reihum, dann dieselbe Übung, dann die folgenden, dann von vorn. */
fun Workout.nextOpenSet(done: SetRef): SetRef? {
  val i = exercises.indexOfFirst { it.key == done.ex }
  if (i < 0) return firstOpenSet()
  val ex = exercises[i]
  if (ex.group != null) {
    val group = exercises.filter { it.group == ex.group }
    val at = group.indexOf(ex)
    for (n in 1..group.size) {
      val e = group[(at + n) % group.size]
      e.firstOpen()?.let { return SetRef(e.key, it.key) }
    }
  } else {
    val after = ex.sets.indexOfFirst { it.key == done.set }
    (ex.sets.drop(after + 1).find { !it.done } ?: ex.firstOpen())?.let { return SetRef(ex.key, it.key) }
  }
  val later = exercises.drop(i + 1).find { it.firstOpen() != null } ?: return firstOpenSet()
  val e = pickInGroup(later)
  return e.firstOpen()?.let { SetRef(e.key, it.key) }
}

/** Pause nach einem Satz; im Supersatz erst nach der letzten Übung der Runde. */
fun Workout.restAfter(exKey: String): Int {
  val ex = exercise(exKey) ?: return 0
  if (ex.group == null) return ex.rest
  return if (exercises.last { it.group == ex.group }.key == ex.key) ex.rest else 0
}

/** Leere Felder mit den letzten Werten füllen; null, wenn Wiederholungen bzw. Zeit fehlen. */
fun completed(ex: Exercise, set: WorkoutSet): SetPatch? {
  val fields = fieldsFor(ex.logging)
  val v = fields.fold(set.values) { acc, f -> acc.set(f, set.effective(f)) }
  if (fields.none { it != Field.WEIGHT && (v.get(it) ?: 0.0) > 0 }) return null
  return SetPatch(ex.key, set.key, v, true)
}

/** Neues Gewicht zieht spätere offene Sätze mit, die leer sind oder dasselbe Gewicht hatten (wie am Handy). */
fun changed(ex: Exercise, setKey: String, f: Field, value: Double?): List<SetPatch> {
  val at = ex.sets.indexOfFirst { it.key == setKey }
  if (at < 0) return emptyList()
  val old = ex.sets[at]
  return ex.sets.mapIndexedNotNull { i, s ->
    val follows = f == Field.WEIGHT && i > at && !s.done && s.type == old.type && (s.weight == null || s.weight == old.weight)
    if (i == at || follows) SetPatch(ex.key, s.key, s.values.set(f, value), s.done) else null
  }
}

fun Workout.apply(op: Op): Workout? {
  if (op is StartOp) return op.workout
  if (op.wid != id) return this
  return when (op) {
    is FinishOp, is DiscardOp -> null
    is AddOp -> copy(exercises = exercises.map { e -> if (e.key != op.ex || e.sets.any { it.key == op.set.key }) e else e.copy(sets = e.sets + op.set) })
    is PatchOp -> {
      val patches = op.sets.associateBy { SetRef(it.ex, it.key) }
      copy(
        exercises = exercises.map { e -> e.copy(sets = e.sets.map { s -> patches[SetRef(e.key, s.key)]?.let { s.with(it.values, it.done) } ?: s }) },
        rest = if (op.rest == null) rest else op.rest.takeIf { it.endsAt > 0 }
      )
    }
    is StartOp -> op.workout
  }
}

/** Stand des Handys plus alles, was es noch nicht bestätigt hat. */
fun merged(phone: PhoneState, pending: List<Op>): Workout? =
  pending.filter { it.seq > (phone.acks[it.src] ?: 0) }.fold(phone.workout) { w, op -> if (op is StartOp) op.workout else w?.apply(op) }

data class Summary(val done: Int, val total: Int, val volume: Double)

fun Workout.summary(): Summary {
  val done = exercises.flatMap { it.sets }.filter { it.done }
  val volume = done.filter { it.type != "warmup" }.sumOf { maxOf(0.0, it.weight ?: 0.0) * ((it.reps ?: 0.0) + (it.repsRight ?: 0.0)) }
  return Summary(done.size, exercises.sumOf { it.sets.size }, volume)
}

private const val KG_PER_LB = 0.45359237

fun displayWeight(kg: Double, unit: String): Double = ((if (unit == "lbs") kg / KG_PER_LB else kg) * 100).roundToLong() / 100.0

fun number(v: Double): String {
  val r = (v * 100).roundToLong() / 100.0
  return (if (r == floor(r)) r.toLong().toString() else r.toString()).replace('.', ',').replace("-", "−")
}

fun clock(seconds: Double): String {
  val s = maxOf(0L, seconds.roundToLong())
  val tail = "%02d".format(s % 60)
  return if (s >= 3600) "%d:%02d:%s".format(s / 3600, s % 3600 / 60, tail) else "${s / 60}:$tail"
}

fun valueText(f: Field, v: Double?, unit: String): String = when {
  v == null -> "–"
  f == Field.WEIGHT -> number(displayWeight(v, unit))
  f == Field.DURATION -> clock(v)
  else -> number(v)
}

fun Exercise.unitLabel(f: Field, unit: String): String = when (f) {
  Field.WEIGHT -> if (logging == "bodyweight_reps") "+$unit" else unit
  Field.REPS -> if (logging == "reps_per_side") "links" else "Wdh."
  Field.REPS_RIGHT -> "rechts"
  Field.DURATION -> "Zeit"
  Field.DISTANCE -> "Meter"
}

/** „24 kg × 10“ – für Listen und „Als Nächstes“. */
fun Exercise.describe(s: WorkoutSet, unit: String): String =
  fieldsFor(logging).mapNotNull { f ->
    s.effective(f)?.let {
      when (f) {
        Field.WEIGHT -> if (it == 0.0) null else "${valueText(f, it, unit)} $unit"
        Field.DISTANCE -> "${valueText(f, it, unit)} m"
        else -> valueText(f, it, unit)
      }
    }
  }.joinToString(" × ").ifEmpty { "–" }

/** Auswahlwerte für das Einstellrad; der aktuelle Wert ist immer dabei. */
fun Exercise.choices(f: Field, current: Double?): List<Double> {
  val base = when (f) {
    Field.WEIGHT -> {
      val fixed = weights.options?.filter { it >= 0 }.orEmpty()
      val bodyweight = logging == "bodyweight_reps"
      when {
        fixed.isNotEmpty() -> if (bodyweight) listOf(0.0) + fixed else fixed
        else -> {
          val step = weights.step.takeIf { it > 0 } ?: 2.5
          // Körpergewicht: negativ = Unterstützung (Band, Maschine).
          val min = if (bodyweight) -20 * step else weights.min
          val max = if (bodyweight) 100.0 else 400.0
          generateSequence(floor(min / step + 1e-6).toLong()) { it + 1 }.map { it * step }.takeWhile { it <= max }.map { maxOf(min, it) }.toList()
        }
      }
    }
    Field.REPS, Field.REPS_RIGHT -> (0..200).map { it.toDouble() }
    Field.DURATION -> (0..120).map { it * 5.0 } + (21..120).map { it * 30.0 }
    Field.DISTANCE -> (0..100).map { it * 5.0 } + (11..200).map { it * 50.0 }
  }
  val all = if (current == null || base.any { abs(it - current) < 0.005 }) base else base + current
  return all.distinct().sorted()
}

fun Exercise.defaultValue(f: Field): Double? = when (f) {
  Field.WEIGHT -> if (logging == "bodyweight_reps") 0.0 else null
  Field.REPS, Field.REPS_RIGHT -> 10.0
  Field.DURATION -> 30.0
  Field.DISTANCE -> 20.0
}

fun choiceIndex(choices: List<Double>, current: Double?): Int =
  if (current == null) 0 else choices.indices.minBy { abs(choices[it] - current) }
