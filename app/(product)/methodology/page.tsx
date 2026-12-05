import spec from "@/ai/scm_spec.json";
import { evaluation } from "@/lib/fleet";

export const metadata = { title: "Methodology" };

export default function MethodologyPage() {
  return (
    <article className="max-w-3xl space-y-6 text-[15px] leading-7 text-muted">
      <div>
        <p className="kicker">Methodology</p>
        <h1 className="mt-2 text-4xl text-white">What the twin assumes, and what it refuses to claim.</h1>
      </div>
      <p>
        GridTwin separates three activities that are often collapsed into one dashboard. Prediction estimates whether a failure window occurs. Causal estimation, under an explicit graph, asks what would change if a treatment were assigned differently. Intervention simulation edits a structural assignment and propagates the consequences. The live twin uses the structural equations that generated the synthetic fleet. Discovery is scored against that graph and is not silently substituted for it.
      </p>
      <h2 className="text-xl text-white">Synthetic world</h2>
      <p>
        Ten transformers are simulated for {spec.hours} hours from seed {spec.seed}. Within each hour the assignment order is grid stress, ambient temperature, the maintenance decision from the previous state, load, voltage fluctuation, overload, cooling, oil moisture, winding temperature, oil temperature, insulation, failure probability, and the failure draw. Voltage is recorded and is caused by grid stress and load. It does not enter the thermal, insulation, or failure equations. That absence is the controlled correlation trap.
      </p>
      <p>
        Maintenance is more likely when lagged insulation is poor, moisture is high, or the unit is old. It then improves cooling, moisture, and insulation. An unadjusted comparison can therefore associate maintenance with higher failure risk even when the structural effect of performing it is protective. The specification stores a planning schedule of {spec.costs.loadUsdPerPctPerDay} credits per load-point per day, a cooling restoration of {spec.costs.coolingBaseUsd} credits plus {spec.costs.coolingUsdPerPoint} credits per point, and {spec.costs.maintenanceUsd} credits for maintenance. The file labels that schedule as USD. It is not a tariff, so the product shows planning credits.
      </p>
      <h2 className="text-xl text-white">Prediction</h2>
      <p>
        The label is any failure in the next 24 hours. Chronological splits keep each label window inside its own split, so training labels do not read test-period failures. Logistic regression, a random forest, and XGBoost are compared on the test window. The deployed scorer is standardized logistic regression because the browser can evaluate its coefficients without a Python service. The lab still reports every model. The best test PR-AUC in this run is {evaluation.summary.bestPrAuc.toFixed(3)} ({evaluation.summary.bestModel}). Accuracy is reported and is not the selection metric.
      </p>
      <h2 className="text-xl text-white">Discovery and inference</h2>
      <p>
        Lagged partial correlation conditions on up to three competing predictors at lags 0, 1, and 2. An edge is removed when any tested conditioning set makes the association fall below the frozen thresholds in the specification. Lagged edges are oriented by time. Contemporaneous edges stay unoriented unless they enter failure probability, which is declared a sink. Linear NOTEARS is the contemporaneous comparison. The displayed method is the one with higher mean pairwise Jaccard stability across transformers. Its ground-truth skeleton F1 in this run is {evaluation.summary.discoveryF1.toFixed(3)}. That score was not used to choose the method or the thresholds.
      </p>
      <p>
        Observational effects use logistic g-computation on the test split with a pre-specified backdoor set, transformer-cluster bootstrap intervals, and a leave-one-confounder refit. Oracle contrasts re-simulate the structural assignment under the named intervention with shared noise. The two estimands are related and are not identical; the lab prints both and the absolute gap. A confidence interval that covers zero is reported as insufficient evidence rather than rounded into a recommendation.
      </p>
      <h2 className="text-xl text-white">Simulation and optimization</h2>
      <p>
        The browser reimplements the same assignment as the Python generator. Parity tests compare explicit-noise rollouts. A unit counterfactual reuses one shock path. The population-style number on screen is the mean of several such paths and is labeled as such. The optimizer enumerates the grid, rejects any point outside the budget or above the risk target, and returns the cheapest survivor. If none exist, it says so and shows the closest risk. SciPy differential evolution is an offline cross-check, not the deployed search.
      </p>
      <h2 className="text-xl text-white">Limits</h2>
      <p>
        This is not a certified engineering model, a forecast for a real substation, or proof that observational discovery has identified real-world causality. The equations are hand-specified, partly nonlinear, and simpler than transformer physics. Discovery can miss weak or thresholded edges. Bootstrap intervals assume the outcome regression is adequate. Costs are not market prices. There is no interference between transformers in the generator. An external language model is not required and is not used to invent edges or effects.
      </p>
      <p>{spec.disclaimer}</p>
    </article>
  );
}
