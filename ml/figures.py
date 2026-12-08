"""Cream-themed matplotlib figures for ml/out/figures/. Colours follow src/styles/tokens.css."""
from __future__ import annotations

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from sklearn.metrics import precision_recall_curve, roc_curve  # noqa: E402

from common import OUT  # noqa: E402

CANVAS, PANEL, LINE, INK, MUTED = "#F5EEDC", "#FFFBF2", "#E3D8C0", "#2E2A24", "#6F6757"
TERRA, MUSTARD, SAGE, SLATE = "#C8643B", "#D8A24A", "#8A9A6B", "#4F6D7A"

plt.rcParams.update({
    "figure.facecolor": CANVAS, "axes.facecolor": PANEL, "axes.edgecolor": LINE, "axes.labelcolor": INK,
    "text.color": INK, "xtick.color": MUTED, "ytick.color": MUTED, "grid.color": LINE, "axes.grid": True,
    "font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "savefig.dpi": 130,
})
FOOT = "Simulated held-out runs, not a claim about real machines"


def _save(fig, name: str) -> None:
    fig.text(0.01, 0.01, FOOT, fontsize=8, color=MUTED)
    fig.tight_layout(rect=(0, 0.04, 1, 1))
    path = OUT / "figures"
    path.mkdir(parents=True, exist_ok=True)
    fig.savefig(path / name)
    plt.close(fig)


def save_figures(m: dict, risk_windows) -> None:
    ev = m["gradual"]["events"]
    fig, ax = plt.subplots(figsize=(6, 3.6))
    ax.hist([ev["model"]["lead_time"]["values"], ev["baseline"]["lead_time"]["values"]], bins=12,
            color=[TERRA, SLATE], label=["Model", "Baseline"])
    ax.set_xlabel("Detection lead time before failure (sim-minutes)"); ax.set_ylabel("Runs"); ax.legend()
    _save(fig, "lead_time.png")

    fig, axes = plt.subplots(1, 2, figsize=(8, 3.6))
    y, p = risk_windows["fail_120"], risk_windows["risk"]
    fpr, tpr, _ = roc_curve(y, p)
    axes[0].plot(fpr, tpr, color=TERRA); axes[0].plot([0, 1], [0, 1], color=LINE, ls="--")
    axes[0].set_title(f"ROC (AUC {m['gradual']['risk']['roc_auc']:.3f})"); axes[0].set_xlabel("False positive rate")
    pr, rc, _ = precision_recall_curve(y, p)
    axes[1].plot(rc, pr, color=SAGE); axes[1].set_title(f"Precision-recall (AP {m['gradual']['risk']['pr_auc']:.3f})")
    axes[1].set_xlabel("Recall")
    _save(fig, "risk_curves.png")

    imp = m["feature_importances"][:12][::-1]
    fig, ax = plt.subplots(figsize=(6, 4))
    ax.barh([i["name"] for i in imp], [i["importance"] for i in imp], color=MUSTARD)
    ax.set_xlabel("Impurity importance (risk model)")
    _save(fig, "feature_importance.png")

    rows = m["gradual"]["recall_by_machine_type"]
    fig, ax = plt.subplots(figsize=(7, 3.6))
    xs = range(len(rows))
    ax.bar([x - 0.2 for x in xs], [r["model"] for r in rows], width=0.4, color=TERRA, label="Model")
    ax.bar([x + 0.2 for x in xs], [r["baseline"] for r in rows], width=0.4, color=SLATE, label="Baseline")
    ax.set_xticks(list(xs), [r["machine_type"] for r in rows], rotation=30)
    ax.set_ylabel("Faults detected before failure"); ax.set_ylim(0, 1.05); ax.legend()
    _save(fig, "recall_by_machine_type.png")
