package app.satzwerk.wear.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonClassDiscriminator
import kotlinx.serialization.json.JsonElement

/** Austauschformat mit dem Handy. Gegenstück: src/domain/watch.ts; gemeinsame Beispiele: wear/fixtures. Gewichte in kg. */
val WatchJson = Json {
  ignoreUnknownKeys = true
  encodeDefaults = true
}

@Serializable
data class Values(
  val weight: Double? = null,
  val reps: Double? = null,
  val repsRight: Double? = null,
  val duration: Double? = null,
  val distance: Double? = null
)

@Serializable
data class WorkoutSet(
  val key: String,
  val type: String = "normal",
  val weight: Double? = null,
  val reps: Double? = null,
  val repsRight: Double? = null,
  val duration: Double? = null,
  val distance: Double? = null,
  val done: Boolean = false,
  val prev: Values? = null
) {
  val values get() = Values(weight, reps, repsRight, duration, distance)

  fun with(v: Values, done: Boolean = this.done) =
    copy(weight = v.weight, reps = v.reps, repsRight = v.repsRight, duration = v.duration, distance = v.distance, done = done)
}

@Serializable
data class WeightRule(val options: List<Double>? = null, val step: Double = 2.5, val min: Double = 0.0)

@Serializable
data class Exercise(
  val key: String,
  val exerciseId: String,
  val name: String,
  val logging: String,
  val group: Int? = null,
  val rest: Int = 0,
  val note: String = "",
  /** Wird unverändert zurückgegeben. */
  val interval: JsonElement? = null,
  val intervalText: String? = null,
  val weights: WeightRule = WeightRule(),
  val sets: List<WorkoutSet>
)

@Serializable
data class Rest(val endsAt: Long, val total: Double)

@Serializable
data class Workout(
  val id: Long,
  val routineId: String? = null,
  val name: String,
  val exercises: List<Exercise>,
  val rest: Rest? = null
)

@Serializable
data class PhoneState(
  val v: Int = 1,
  val unit: String = "kg",
  val acks: Map<String, Long> = emptyMap(),
  val workout: Workout? = null
)

@Serializable
data class RoutineInfo(val id: String, val name: String, val exercises: Int, val sets: Int)

@Serializable
data class RoutineList(val v: Int = 1, val routines: List<RoutineInfo> = emptyList())

@Serializable
data class SetPatch(val ex: String, val key: String, val values: Values, val done: Boolean)

/** Änderung an das Handy. Trägt absolute Werte, doppeltes Anwenden schadet also nicht. */
@OptIn(kotlinx.serialization.ExperimentalSerializationApi::class)
@Serializable
@JsonClassDiscriminator("t")
sealed interface Op {
  val src: String
  val seq: Long
  val at: Long
  val wid: Long
}

@Serializable
@SerialName("start")
data class StartOp(override val src: String, override val seq: Long, override val at: Long, override val wid: Long, val workout: Workout) : Op

/** `rest` null = Pause unverändert, `endsAt` 0 = Pause beendet. */
@Serializable
@SerialName("patch")
data class PatchOp(
  override val src: String,
  override val seq: Long,
  override val at: Long,
  override val wid: Long,
  val sets: List<SetPatch>,
  val rest: Rest? = null
) : Op

@Serializable
@SerialName("add")
data class AddOp(override val src: String, override val seq: Long, override val at: Long, override val wid: Long, val ex: String, val set: WorkoutSet) : Op

@Serializable
@SerialName("finish")
data class FinishOp(override val src: String, override val seq: Long, override val at: Long, override val wid: Long) : Op

@Serializable
@SerialName("discard")
data class DiscardOp(override val src: String, override val seq: Long, override val at: Long, override val wid: Long) : Op
