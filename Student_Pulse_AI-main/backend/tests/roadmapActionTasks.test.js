import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoadmapActionTasks } from '../src/roadmapActionTasks.js'

test('creates ordered to-do tasks from roadmap milestones', () => {
  const roadmap = {
    milestones: [
      { _id: 'milestone-1', title: 'Build a portfolio', description: 'Complete a project.', priority: 'High', durationWeeks: 2, completed: false },
      { _id: 'milestone-2', title: 'Prepare for interviews', description: 'Practice answers.', priority: 'Medium', durationWeeks: 1, completed: true },
    ],
  }

  assert.deepEqual(createRoadmapActionTasks(roadmap), [
    {
      title: 'Build a portfolio',
      description: 'Complete a project.',
      priority: 'High',
      status: 'todo',
      roadmapMilestoneId: 'milestone-1',
      roadmapOrder: 0,
      roadmapDurationWeeks: 2,
    },
    {
      title: 'Prepare for interviews',
      description: 'Practice answers.',
      priority: 'Medium',
      status: 'done',
      roadmapMilestoneId: 'milestone-2',
      roadmapOrder: 1,
      roadmapDurationWeeks: 1,
    },
  ])
})

test('preserves task status when rebuilding the same roadmap to-do list', () => {
  const roadmap = {
    milestones: [
      { _id: 'milestone-1', title: 'Build a portfolio', description: '', priority: 'High', durationWeeks: 2, completed: false },
    ],
  }
  const existingTasks = [{ roadmapMilestoneId: 'milestone-1', status: 'in-progress' }]

  assert.equal(createRoadmapActionTasks(roadmap, existingTasks)[0].status, 'in-progress')
})
