"use client"

import { useState, useEffect } from "react"
import { Plus, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/ui/dialog"
import { toast } from "@/hooks/use-toast"
import { getAllFabricPatterns } from "@/data/fabric-patterns"
import { PatternIcon } from "@/components/admin/pattern-icon"
import type { FabricDto } from "@/lib/fabric"

interface FabricSelectorProps {
  value: string
  onValueChange: (value: string) => void
  onFabricAdded?: (fabric: FabricDto) => void
  label?: string
  htmlFor?: string
  triggerClassName?: string
  showAddOption?: boolean
}

export function FabricSelector({
  value,
  onValueChange,
  onFabricAdded,
  label = "Fabric",
  htmlFor = "fabric",
  triggerClassName = "h-12 bg-white border-[#D9CFC7] text-[#000000] focus:border-[#8B5A3C] focus:ring-[#8B5A3C] text-base font-semibold",
  showAddOption = true,
}: FabricSelectorProps) {
  const [allFabrics, setAllFabrics] = useState<FabricDto[]>([])
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [newFabricName, setNewFabricName] = useState("")
  const [newFabricColour, setNewFabricColour] = useState("")
  const [newFabricId, setNewFabricId] = useState("")
  const [newFabricCostPerSqMeter, setNewFabricCostPerSqMeter] = useState("0")
  const [newFabricImage, setNewFabricImage] = useState<File | null>(null)
  const [newFabricPattern, setNewFabricPattern] = useState("pattern-solid")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const allPatterns = getAllFabricPatterns()

  useEffect(() => {
    const fetchFabrics = async () => {
      try {
        const response = await fetch("/api/fabrics")
        const data = await response.json()
        if (!response.ok || !data?.success || !Array.isArray(data.fabrics)) {
          throw new Error(data?.message || "Failed to fetch fabrics")
        }
        setAllFabrics(data.fabrics)
      } catch (error) {
        console.error("[v0] Error fetching fabrics:", error)
      }
    }
    fetchFabrics()
  }, [])

  const handleAddFabric = async () => {
    const costPerSqMeter = Number(newFabricCostPerSqMeter)
    if (
      !newFabricName.trim() ||
      !newFabricColour.trim() ||
      !newFabricId.trim() ||
      !Number.isFinite(costPerSqMeter) ||
      costPerSqMeter < 0
    ) {
      toast({
        title: "Error",
        description: "Enter a fabric name, colour, ID, and a non-negative cost.",
        variant: "destructive",
      })
      return
    }

    // Check for duplicate ID
    if (allFabrics.some((fabric) => fabric.fabricId === newFabricId || fabric.id === newFabricId)) {
      toast({
        title: "Error",
        description: "This Fabric ID already exists",
        variant: "destructive",
      })
      return
    }

    setIsSubmitting(true)
    try {
      const formData = new FormData()
      formData.append("fabricId", newFabricId.trim())
      formData.append("fabricName", newFabricName.trim())
      formData.append("fabricColour", newFabricColour.trim())
      formData.append("costPerSqMeter", String(costPerSqMeter))
      formData.append("pattern", newFabricPattern)
      if (newFabricImage) formData.append("image", newFabricImage)

      const response = await fetch("/api/fabrics", {
        method: "POST",
        body: formData,
      })

      const data = await response.json()

      if (response.ok && data?.success && data.fabric) {
        const newFabric = data.fabric as FabricDto
        setAllFabrics((prev) => [...prev, newFabric])
        onValueChange(newFabric.fabricId)
        onFabricAdded?.(newFabric)
        setNewFabricName("")
        setNewFabricColour("")
        setNewFabricId("")
        setNewFabricCostPerSqMeter("0")
        setNewFabricImage(null)
        setNewFabricPattern("pattern-solid")
        setIsAddDialogOpen(false)
        toast({
          title: "Success",
          description: "Fabric added successfully",
        })
      } else {
        throw new Error(data?.message || "Failed to add fabric")
      }
    } catch (error) {
      console.error("[v0] Error adding fabric:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add fabric",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor} className="text-sm text-[#6D4530] sm:text-base font-medium">
        {label}
      </Label>
      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
        <Select value={value || ""} onValueChange={onValueChange}>
          <SelectTrigger id={htmlFor} className={triggerClassName}>
            <SelectValue placeholder="Select fabric" />
          </SelectTrigger>
          <SelectContent className="bg-white border-[#D9CFC7]">
            {allFabrics.map((fabric) => {
              const pattern = fabric.pattern ? allPatterns.find(p => p.id === fabric.pattern) : null
              const fabricId = fabric.fabricId || fabric.id
              return (
                <SelectItem key={fabricId} value={fabricId} className="text-sm sm:text-base">
                  <div className="flex items-center gap-2">
                    {fabric.image ? (
                      <img
                        src={fabric.image}
                        alt={fabric.displayName}
                        className="h-4 w-4 sm:h-5 sm:w-5 rounded object-cover"
                      />
                    ) : pattern ? (
                      <PatternIcon patternId={fabric.pattern} size="sm" />
                    ) : null}
                    <span>{fabric.displayName}</span>
                    {pattern && (
                      <span className="text-xs text-gray-400 ml-1">({pattern.name})</span>
                    )}
                  </div>
                </SelectItem>
              )
            })}
            {showAddOption && <div className="border-t border-[#D9CFC7] my-1" />}
            {showAddOption && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setIsAddDialogOpen(true)
                }}
                className="w-full px-3 py-2 text-sm sm:text-base text-left text-[#8B5A3C] hover:bg-[#FFF5E6] flex items-center gap-2 font-medium"
              >
                <Plus className="h-4 w-4" />
                Add New Fabric
              </button>
            )}
          </SelectContent>
        </Select>
        {showAddOption && (
          <Button
            type="button"
            onClick={() => setIsAddDialogOpen(true)}
            size="icon"
            className="h-10 w-10 sm:h-12 sm:w-12 bg-[#8B5A3C] hover:bg-[#6D4530] flex-shrink-0"
            title="Add new fabric"
          >
            <Plus className="h-5 w-5" />
          </Button>
        )}
      </div>

      {/* Add Fabric Dialog - Properly Responsive */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent
          className="w-[95vw] max-w-md mx-auto p-0 gap-0 rounded-lg border border-[#D9CFC7] bg-white shadow-lg"
          showCloseButton={false}
          // Don't let Radix move focus back on close – that focus jump scrolls the
          // parent "Add/Edit Product" modal away from the variant being edited.
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#D9CFC7] px-4 sm:px-6 py-3 sm:py-4">
            <DialogTitle className="text-base sm:text-lg font-semibold text-[#6D4530]">
              Add New Fabric
            </DialogTitle>
            <DialogClose className="rounded-sm opacity-70 ring-offset-white transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-[#8B5A3C] focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-slate-100">
              <X className="h-4 w-4 sm:h-5 sm:w-5 text-[#6D4530]" />
              <span className="sr-only">Close</span>
            </DialogClose>
          </div>

          {/* Content */}
          <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="fabric-name" className="text-sm sm:text-base text-[#6D4530] font-medium">
                Fabric Name<span className="text-red-500">*</span>
              </Label>
              <Input
                id="fabric-name"
                placeholder="e.g., Cotton"
                value={newFabricName}
                onChange={(e) => setNewFabricName(e.target.value)}
                className="h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7] focus:border-[#8B5A3C] focus:ring-[#8B5A3C]"
                disabled={isSubmitting}
                maxLength={50}
              />
              <p className="text-xs text-gray-500">Material/type of fabric</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fabric-colour" className="text-sm sm:text-base text-[#6D4530] font-medium">
                Fabric Colour<span className="text-red-500">*</span>
              </Label>
              <Input
                id="fabric-colour"
                placeholder="e.g., Gingham Blue"
                value={newFabricColour}
                onChange={(e) => setNewFabricColour(e.target.value)}
                className="h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7] focus:border-[#8B5A3C] focus:ring-[#8B5A3C]"
                disabled={isSubmitting}
                maxLength={50}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fabric-id" className="text-sm sm:text-base text-[#6D4530] font-medium">
                Fabric ID<span className="text-red-500">*</span>
              </Label>
              <Input
                id="fabric-id"
                placeholder="e.g., premium-velvet"
                value={newFabricId}
                onChange={(e) => setNewFabricId(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                className="h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7] focus:border-[#8B5A3C] focus:ring-[#8B5A3C]"
                disabled={isSubmitting}
                maxLength={30}
              />
              <p className="text-xs text-gray-500">Unique identifier (lowercase, hyphens allowed)</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fabric-cost-per-sq-meter" className="text-sm sm:text-base text-[#6D4530] font-medium">
                Cost per sq. meter (₹)
              </Label>
              <Input
                id="fabric-cost-per-sq-meter"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g., 500"
                value={newFabricCostPerSqMeter}
                onChange={(event) => setNewFabricCostPerSqMeter(event.target.value)}
                className="h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7] focus:border-[#8B5A3C] focus:ring-[#8B5A3C]"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fabric-image" className="text-sm sm:text-base text-[#6D4530] font-medium">
                Fabric Image
              </Label>
              <Input
                id="fabric-image"
                type="file"
                accept="image/*"
                onChange={(event) => setNewFabricImage(event.target.files?.[0] || null)}
                className="h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7]"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fabric-pattern" className="text-sm sm:text-base text-[#6D4530] font-medium">
                Pattern Design<span className="text-red-500">*</span>
              </Label>
              <Select value={newFabricPattern} onValueChange={setNewFabricPattern}>
                <SelectTrigger 
                  id="fabric-pattern" 
                  className="h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7] focus:border-[#8B5A3C] focus:ring-[#8B5A3C]"
                  disabled={isSubmitting}
                >
                  <SelectValue placeholder="Select pattern" />
                </SelectTrigger>
                <SelectContent className="bg-white border-[#D9CFC7]">
                  {allPatterns.map((pattern) => (
                    <SelectItem key={pattern.id} value={pattern.id} className="text-sm sm:text-base">
                      <div className="flex items-center gap-2">
                        <PatternIcon patternId={pattern.id} size="sm" />
                        <span>{pattern.name}</span>
                        <span className="text-xs text-gray-400">({pattern.type})</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">Choose the default pattern for this fabric</p>
            </div>
          </div>

          {/* Footer */}
          <div className="flex gap-2 px-4 sm:px-6 py-3 sm:py-4 border-t border-[#D9CFC7] bg-gray-50">
            <Button
              type="button"
              onClick={() => setIsAddDialogOpen(false)}
              disabled={isSubmitting}
              variant="outline"
              className="flex-1 h-9 sm:h-10 text-sm sm:text-base border-[#D9CFC7] text-[#6D4530] hover:bg-[#FFF5E6]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleAddFabric}
              disabled={
                isSubmitting ||
                !newFabricName.trim() ||
                !newFabricColour.trim() ||
                !newFabricId.trim() ||
                !Number.isFinite(Number(newFabricCostPerSqMeter)) ||
                Number(newFabricCostPerSqMeter) < 0
              }
              className="flex-1 h-9 sm:h-10 bg-[#8B5A3C] hover:bg-[#6D4530] text-white font-medium text-sm sm:text-base"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Adding
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" />
                  Add
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
