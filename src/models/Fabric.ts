import mongoose, { Schema, models } from "mongoose"

export interface IFabric {
  _id?: string
  fabricName: string
  fabricColour?: string
  costPerSqMeter?: number
  fabricId: string
  image?: string
  pattern?: string
  name?: string
  id?: string
  createdAt?: Date
  updatedAt?: Date
}

const FabricSchema = new Schema<IFabric>(
  {
    fabricName: {
      type: String,
      required: [true, "Fabric name is required"],
      trim: true,
      maxlength: [100, "Fabric name cannot exceed 100 characters"],
    },
    fabricColour: {
      type: String,
      trim: true,
      maxlength: [100, "Fabric colour cannot exceed 100 characters"],
    },
    costPerSqMeter: {
      type: Number,
      min: [0, "Fabric cost per square meter cannot be negative"],
      default: 0,
    },
    fabricId: {
      type: String,
      required: [true, "Fabric ID is required"],
      trim: true,
      maxlength: [100, "Fabric ID cannot exceed 100 characters"],
    },
    name: {
      type: String,
      trim: true,
      select: true,
    },
    id: {
      type: String,
      trim: true,
      select: true,
    },
    image: {
      type: String,
      trim: true,
    },
    pattern: {
      type: String,
      default: "pattern-solid",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
)

FabricSchema.index(
  { fabricName: 1, fabricColour: 1 },
  {
    unique: true,
    partialFilterExpression: {
      fabricName: { $type: "string" },
      fabricColour: { $type: "string" },
    },
  },
)
FabricSchema.index(
  { fabricId: 1 },
  { unique: true, partialFilterExpression: { fabricId: { $type: "string" } } },
)

// Prevent re-creation of model
if (models.Fabric) {
  delete models.Fabric
}

const Fabric = mongoose.model<IFabric>("Fabric", FabricSchema)

let legacyIndexMigration: Promise<void> | null = null

export async function removeLegacyFabricIndexes(): Promise<void> {
  if (!legacyIndexMigration) {
    legacyIndexMigration = (async () => {
      const indexes = await Fabric.collection.indexes()
      const legacyUniqueIndexes = indexes.filter(
        (index) =>
          index.unique === true &&
          Object.keys(index.key).some((key) => key === "name" || key === "id"),
      )

      for (const index of legacyUniqueIndexes) {
        if (!index.name) continue
        try {
          await Fabric.collection.dropIndex(index.name)
        } catch (error) {
          if ((error as { code?: number }).code !== 27) throw error
        }
      }
    })().catch((error) => {
      legacyIndexMigration = null
      throw error
    })
  }
  await legacyIndexMigration
}

export default Fabric
