import { runDescribe, type DescribeJob, type DescribeResult } from "./describe";
import {
  runValidation,
  type ValidationJob,
  type ValidationReport,
} from "./runValidation";

/** The jobs the build bundle answers; a job without `command` is a validation. */
export type Job = ValidationJob | DescribeJob;

const isDescribeJob = (job: unknown): job is DescribeJob =>
  typeof job === "object" &&
  job !== null &&
  (job as { command?: unknown }).command === "describe";

export const dispatchJob = (job: unknown): ValidationReport | DescribeResult =>
  isDescribeJob(job) ? runDescribe(job) : runValidation(job as ValidationJob);
