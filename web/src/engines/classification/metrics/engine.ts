import type { ConfusionMatrix, ClassificationMetrics, RocPoint } from './types';

/**
 * Build a confusion matrix from ground-truth labels and predicted scores
 * thresholded at `threshold`.
 *
 * @param yt  Ground-truth binary labels (0 or 1).
 * @param scores  Continuous prediction scores in [0, 1].
 * @param threshold  Decision threshold τ (default 0.5).
 */
export function computeConfusionMatrix(
  yt: number[],
  scores: number[],
  threshold = 0.5
): ConfusionMatrix {
  let TP = 0,
    FP = 0,
    TN = 0,
    FN = 0;

  for (let i = 0; i < yt.length; i++) {
    const actual = yt[i] ?? 0;
    const predicted = (scores[i] ?? 0) >= threshold ? 1 : 0;

    if (actual === 1 && predicted === 1) TP++;
    else if (actual === 0 && predicted === 1) FP++;
    else if (actual === 0 && predicted === 0) TN++;
    else FN++;
  }

  return { TP, FP, TN, FN };
}

/**
 * Compute all standard classification metrics from a confusion matrix.
 * Returns NaN for metrics where the denominator is zero (e.g. precision
 * when no positive predictions are made).
 */
export function computeClassificationMetrics(cm: ConfusionMatrix): ClassificationMetrics {
  const { TP, FP, TN, FN } = cm;
  const total = TP + FP + TN + FN;

  const accuracy = total === 0 ? NaN : (TP + TN) / total;
  const precision = TP + FP === 0 ? NaN : TP / (TP + FP);
  const recall = TP + FN === 0 ? NaN : TP / (TP + FN);
  const specificity = TN + FP === 0 ? NaN : TN / (TN + FP);

  const f1Denom = (precision || 0) + (recall || 0);
  const f1 =
    isNaN(precision) || isNaN(recall) || f1Denom === 0
      ? NaN
      : (2 * (precision || 0) * (recall || 0)) / f1Denom;

  const mccDenom = Math.sqrt((TP + FP) * (TP + FN) * (TN + FP) * (TN + FN));
  const mcc = mccDenom === 0 ? 0 : (TP * TN - FP * FN) / mccDenom;

  const balancedAccuracy =
    isNaN(recall) || isNaN(specificity) ? NaN : ((recall || 0) + (specificity || 0)) / 2;

  return { accuracy, precision, recall, specificity, f1, mcc, balancedAccuracy };
}

/**
 * Build an exact ROC curve by sweeping distinct observed score values.
 * Unlike a fixed [0, 1] threshold grid, this preserves ranking information
 * for arbitrary finite score scales (including unbounded model margins).
 *
 * @param yt Ground-truth binary labels (0 or 1).
 * @param scores Continuous prediction scores.
 * @param steps Retained for API compatibility; exact thresholds are used.
 * @returns Operating points ordered from (0,0) to (1,1).
 */
export function computeRocCurve(yt: number[], scores: number[], _steps = 100): RocPoint[] {
  if (yt.length !== scores.length) {
    throw new Error('Labels and scores must have the same length.');
  }
  if (yt.some((label) => label !== 0 && label !== 1)) {
    throw new Error('Ground-truth labels must be binary (0 or 1).');
  }
  if (scores.some((score) => !Number.isFinite(score))) {
    throw new Error('Prediction scores must be finite numbers.');
  }

  const positiveCount = yt.filter((label) => label === 1).length;
  const negativeCount = yt.length - positiveCount;
  if (positiveCount === 0 || negativeCount === 0) {
    throw new Error('ROC curve requires at least one positive and one negative label.');
  }

  const ranked = scores
    .map((score, index) => ({ score, label: yt[index]! }))
    .sort((a, b) => b.score - a.score);

  const points: RocPoint[] = [{ threshold: Infinity, tpr: 0, fpr: 0 }];
  let truePositives = 0;
  let falsePositives = 0;
  let index = 0;

  while (index < ranked.length) {
    const threshold = ranked[index]!.score;

    // Process tied scores together so ties cannot create artificial ranking.
    while (index < ranked.length && ranked[index]!.score === threshold) {
      if (ranked[index]!.label === 1) truePositives++;
      else falsePositives++;
      index++;
    }

    points.push({
      threshold,
      tpr: truePositives / positiveCount,
      fpr: falsePositives / negativeCount,
    });
  }

  return points;
}

/**
 * Compute AUC using the trapezoidal rule over the ROC curve.
 * Assumes points are ordered from (fpr=0, tpr=0) to (fpr=1, tpr=1).
 */
export function computeAUC(roc: RocPoint[]): number {
  if (roc.length < 2) return 0;

  let auc = 0;
  for (let i = 1; i < roc.length; i++) {
    const prev = roc[i - 1]!;
    const curr = roc[i]!;
    const dFpr = curr.fpr - prev.fpr;
    if (dFpr > 0) {
      // Trapezoid: average height × width
      auc += ((prev.tpr + curr.tpr) / 2) * dFpr;
    }
  }

  return Math.max(0, Math.min(1, auc));
}


/**
 * Select the finite-threshold ROC operating point nearest to a requested
 * decision threshold. The ROC origin uses an infinite threshold sentinel
 * and is not a usable operating point for a finite decision threshold.
 */
export function findClosestRocPoint(roc: RocPoint[], targetThreshold: number): RocPoint {
  const candidates = roc.filter((point) => Number.isFinite(point.threshold));
  if (candidates.length === 0) {
    const first = roc[0];
    if (!first) throw new Error('ROC curve must contain at least one point.');
    return first;
  }

  return candidates.reduce((best, point) =>
    Math.abs(point.threshold - targetThreshold) < Math.abs(best.threshold - targetThreshold)
      ? point
      : best
  );
}
