export interface JobStep {
  label: string
  status: 'pending' | 'running' | 'done' | 'error'
  detail?: string
}

export interface Job {
  id: string
  status: 'running' | 'done' | 'error'
  steps: JobStep[]
  outputs: string[]       // display paths or download URLs
  downloadKeys?: string[] // for cloud: "jobId/filename.mp4"
  error?: string
}

const jobs = new Map<string, Job>()

export function createJob(id: string, stepLabels: string[]): Job {
  const job: Job = {
    id,
    status: 'running',
    steps: stepLabels.map(label => ({ label, status: 'pending' })),
    outputs: [],
  }
  jobs.set(id, job)
  return job
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id)
}

export function updateStep(id: string, stepIndex: number, update: Partial<JobStep>) {
  const job = jobs.get(id)
  if (!job) return
  Object.assign(job.steps[stepIndex], update)
}

export function finishJob(id: string, outputs: string[], error?: string, downloadKeys?: string[]) {
  const job = jobs.get(id)
  if (!job) return
  job.status = error ? 'error' : 'done'
  job.outputs = outputs
  if (error) job.error = error
  if (downloadKeys) job.downloadKeys = downloadKeys
}
