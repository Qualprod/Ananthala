"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { Trash2, Plus, Loader2, Pencil } from "lucide-react"

interface Fabric {
  id: string
  name: string
  fabricColour?: string
  costPerSqMeter?: number
  image?: string
}

interface FabricEditForm {
  name: string
  fabricColour: string
  id: string
  costPerSqMeter: string
  imageFile: File | null
  imagePreview: string
}

export default function AdminFabricsPage() {
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isAdding, setIsAdding] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    fabricColour: "",
    id: "",
    costPerSqMeter: "0",
    imageFile: null as File | null,
    imagePreview: "",
  })
  const [editingFabric, setEditingFabric] = useState<Fabric | null>(null)
  const [editFormData, setEditFormData] = useState<FabricEditForm>({
    name: "",
    fabricColour: "",
    id: "",
    costPerSqMeter: "0",
    imageFile: null,
    imagePreview: "",
  })
  const [isUpdating, setIsUpdating] = useState(false)
  const { toast } = useToast()

  // Fetch fabrics on mount
  useEffect(() => {
    fetchFabrics()
  }, [])

  const fetchFabrics = async () => {
    try {
      setIsLoading(true)
      const response = await fetch("/api/fabrics")
      const data = await response.json()
      if (data.success) {
        setFabrics(data.fabrics || [])
      }
    } catch (error) {
      console.error("Error fetching fabrics:", error)
      toast({
        title: "Error",
        description: "Failed to load fabrics",
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onloadend = () => {
        setFormData((prev) => ({
          ...prev,
          imageFile: file,
          imagePreview: reader.result as string,
        }))
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const costPerSqMeter = Number(formData.costPerSqMeter)
    if (
      !formData.name.trim() ||
      !formData.fabricColour.trim() ||
      !formData.id.trim() ||
      !Number.isFinite(costPerSqMeter) ||
      costPerSqMeter < 0
    ) {
      toast({
        title: "Error",
        description: "Enter the required fabric details and a non-negative cost per square meter",
        variant: "destructive",
      })
      return
    }

    try {
      setIsAdding(true)
      const data = new FormData()
      data.append("fabricName", formData.name.trim())
      data.append("fabricColour", formData.fabricColour.trim())
      data.append("fabricId", formData.id.trim())
      data.append("costPerSqMeter", String(costPerSqMeter))
      if (formData.imageFile) {
        data.append("image", formData.imageFile)
      }

      const response = await fetch("/api/fabrics", {
        method: "POST",
        body: data,
      })

      const result = await response.json()

      if (result.success) {
        toast({
          title: "Success",
          description: "Fabric added successfully",
        })
        setFormData({
          name: "",
          fabricColour: "",
          id: "",
          costPerSqMeter: "0",
          imageFile: null,
          imagePreview: "",
        })
        fetchFabrics()
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to add fabric",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error adding fabric:", error)
      toast({
        title: "Error",
        description: "Failed to add fabric",
        variant: "destructive",
      })
    } finally {
      setIsAdding(false)
    }
  }

  const handleDelete = async (fabricId: string) => {
    if (!confirm("Are you sure you want to delete this fabric?")) return

    try {
      const response = await fetch(`/api/fabrics/${fabricId}`, {
        method: "DELETE",
      })

      const result = await response.json()

      if (result.success) {
        toast({
          title: "Success",
          description: "Fabric deleted successfully",
        })
        fetchFabrics()
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to delete fabric",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Error deleting fabric:", error)
      toast({
        title: "Error",
        description: "Failed to delete fabric",
        variant: "destructive",
      })
    }
  }

  const handleEdit = (fabric: Fabric) => {
    setEditingFabric(fabric)
    setEditFormData({
      name: fabric.name || "Fabric",
      fabricColour: fabric.fabricColour || fabric.name || "",
      id: fabric.id,
      costPerSqMeter: String(fabric.costPerSqMeter ?? 0),
      imageFile: null,
      imagePreview: "",
    })
  }

  const handleEditImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onloadend = () => {
      setEditFormData((previous) => ({
        ...previous,
        imageFile: file,
        imagePreview: String(reader.result || ""),
      }))
    }
    reader.readAsDataURL(file)
  }

  const handleEditSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editingFabric) return

    const costPerSqMeter = Number(editFormData.costPerSqMeter)
    if (
      !editFormData.name.trim() ||
      !editFormData.fabricColour.trim() ||
      !editFormData.id.trim() ||
      !Number.isFinite(costPerSqMeter) ||
      costPerSqMeter < 0
    ) {
      toast({
        title: "Error",
        description: "Enter the required fabric details and a non-negative cost per square meter",
        variant: "destructive",
      })
      return
    }

    try {
      setIsUpdating(true)
      const data = new FormData()
      data.append("fabricName", editFormData.name.trim())
      data.append("fabricColour", editFormData.fabricColour.trim())
      data.append("fabricId", editFormData.id.trim())
      data.append("costPerSqMeter", String(costPerSqMeter))
      if (editFormData.imageFile) data.append("image", editFormData.imageFile)

      const response = await fetch(`/api/fabrics/${encodeURIComponent(editingFabric.id)}`, {
        method: "PUT",
        body: data,
      })
      const result = await response.json()

      if (!response.ok || !result.success) {
        toast({
          title: "Error",
          description: result.message || "Failed to update fabric",
          variant: "destructive",
        })
        return
      }

      toast({ title: "Success", description: "Fabric updated successfully" })
      setEditingFabric(null)
      fetchFabrics()
    } catch (error) {
      console.error("Error updating fabric:", error)
      toast({
        title: "Error",
        description: "Failed to update fabric",
        variant: "destructive",
      })
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-2xl font-bold text-foreground mb-8">Manage Fabrics</h1>

        {/* Add Fabric Form */}
        <div className="bg-white border border-[#E5D5C5] rounded-lg p-6 mb-8">
          <h2 className="text-xl font-semibold text-foreground mb-6">Add New Fabric</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Fabric Name *
                </label>
                <Input
                  type="text"
                  placeholder="e.g., Cotton"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Fabric Colour *
                </label>
                <Input
                  type="text"
                  placeholder="e.g., Gingham Blue"
                  value={formData.fabricColour}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, fabricColour: e.target.value }))
                  }
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Fabric ID *
                </label>
                <Input
                  type="text"
                  placeholder="e.g., gingham-blue"
                  value={formData.id}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, id: e.target.value }))
                  }
                  className="w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Cost per sq. meter (₹)
                </label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g., 500"
                  value={formData.costPerSqMeter}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, costPerSqMeter: e.target.value }))
                  }
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Fabric Image
              </label>
              <div className="flex gap-4">
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="flex-1"
                />
                {formData.imagePreview && (
                  <img
                    src={formData.imagePreview}
                    alt="Preview"
                    className="w-16 h-16 object-cover rounded border border-[#E5D5C5]"
                  />
                )}
              </div>
            </div>

            <Button
              type="submit"
              disabled={isAdding}
              className="bg-[#8B5A3C] hover:bg-[#6D4530] text-white w-full md:w-auto"
            >
              {isAdding ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Adding...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Add Fabric
                </span>
              )}
            </Button>
          </form>
        </div>

        {/* Fabrics List */}
        <div className="bg-white border border-[#E5D5C5] rounded-lg p-6">
          <h2 className="text-xl font-semibold text-foreground mb-6">Available Fabrics</h2>
          
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-[#8B5A3C]" />
            </div>
          ) : fabrics.length === 0 ? (
            <p className="text-center text-foreground/70 py-8">
              No fabrics added yet. Create your first fabric above.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {fabrics.map((fabric) => (
                <div
                  key={fabric.id}
                  className="border border-[#E5D5C5] rounded-lg p-4 hover:shadow-md transition-shadow"
                >
                  <img
                    src={fabric.image || "/placeholder.svg"}
                    alt={
                      fabric.image
                        ? `${fabric.name || "Fabric"} - ${fabric.fabricColour || fabric.name || "Colour"}`
                        : "Fabric image placeholder"
                    }
                    onError={(event) => {
                      if (event.currentTarget.src !== `${window.location.origin}/placeholder.svg`) {
                        event.currentTarget.src = "/placeholder.svg"
                      }
                    }}
                    className="w-full h-32 object-cover rounded mb-3"
                  />
                  <div className="space-y-2 mb-4">
                    <h3 className="font-semibold text-foreground">
                      {fabric.name || "Fabric"} - {fabric.fabricColour || fabric.name || "Colour"}
                    </h3>
                    <p className="text-sm text-foreground/70 break-words">{fabric.id}</p>
                    <p className="text-sm font-medium text-[#6D4530]">
                      ₹{Number(fabric.costPerSqMeter ?? 0).toLocaleString("en-IN")} / m²
                    </p>
                  </div>
                  <div className="flex justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-[#4A2F1F] hover:bg-[#F5F1ED]"
                      title="Edit fabric"
                      onClick={() => handleEdit(fabric)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-500 hover:bg-red-50"
                      title="Delete fabric"
                      onClick={() => handleDelete(fabric.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={Boolean(editingFabric)}
        onOpenChange={(open) => {
          if (!open && !isUpdating) setEditingFabric(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto border-[#E5D5C5] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-[#6D4530]">Edit Fabric</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Fabric Name *</label>
              <Input
                value={editFormData.name}
                onChange={(event) => setEditFormData((previous) => ({ ...previous, name: event.target.value }))}
                required
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Fabric Colour *</label>
              <Input
                value={editFormData.fabricColour}
                onChange={(event) =>
                  setEditFormData((previous) => ({ ...previous, fabricColour: event.target.value }))
                }
                required
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Fabric ID *</label>
              <Input
                value={editFormData.id}
                onChange={(event) => setEditFormData((previous) => ({ ...previous, id: event.target.value }))}
                readOnly
              />
              <p className="mt-1 text-xs text-foreground/60">Fabric IDs are fixed because products reference them.</p>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">
                Cost per sq. meter (₹)
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g., 500"
                value={editFormData.costPerSqMeter}
                onChange={(event) =>
                  setEditFormData((previous) => ({ ...previous, costPerSqMeter: event.target.value }))
                }
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Fabric Image</label>
              <Input type="file" accept="image/*" onChange={handleEditImageChange} />
              {(editFormData.imagePreview || editingFabric?.image) && (
                <img
                  src={editFormData.imagePreview || editingFabric?.image}
                  alt="Fabric preview"
                  className="mt-3 h-20 w-20 rounded border border-[#E5D5C5] object-cover"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditingFabric(null)} disabled={isUpdating}>
                Cancel
              </Button>
              <Button type="submit" className="bg-[#8B5A3C] text-white hover:bg-[#6D4530]" disabled={isUpdating}>
                {isUpdating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
