const validStatuses = new Set(['todo', 'in-progress', 'done'])

export function createRoadmapActionTasks(roadmap, existingTasks = []) {
  const existingByMilestone = new Map(
    existingTasks.map((task) => [String(task.roadmapMilestoneId), task.status]),
  )

  return roadmap.milestones.map((milestone, roadmapOrder) => {
    const previousStatus = existingByMilestone.get(String(milestone._id))
    return {
      title: String(milestone.title).slice(0, 200),
      description: String(milestone.description || '').slice(0, 2000),
      priority: milestone.priority,
      status: validStatuses.has(previousStatus)
        ? previousStatus
        : milestone.completed ? 'done' : 'todo',
      roadmapMilestoneId: milestone._id,
      roadmapOrder,
      roadmapDurationWeeks: milestone.durationWeeks,
    }
  })
}
