"""Gap detection utilities for embedding visualization."""

import numpy as np
from scipy.stats import gaussian_kde


def find_sparse_regions(
    points_2d: np.ndarray,
    bandwidth: float = 0.3,
    threshold_percentile: float = 10,
    max_gaps: int = 30,
) -> list[dict]:
    """Find sparse regions in a 2D point set using kernel density estimation.

    Args:
        points_2d: Array of shape (n, 2) with 2D coordinates.
        bandwidth: KDE bandwidth parameter.
        threshold_percentile: Percentile below which regions are considered gaps.
        max_gaps: Maximum number of gap regions to return.

    Returns:
        List of gap region dicts with x, y, z, radius, density fields.
    """
    if len(points_2d) < 10:
        return []

    kde = gaussian_kde(points_2d.T, bw_method=bandwidth)

    x_min, x_max = points_2d[:, 0].min() - 1, points_2d[:, 0].max() + 1
    y_min, y_max = points_2d[:, 1].min() - 1, points_2d[:, 1].max() + 1

    xx, yy = np.meshgrid(
        np.linspace(x_min, x_max, 50),
        np.linspace(y_min, y_max, 50),
    )
    grid_points = np.vstack([xx.ravel(), yy.ravel()])
    densities = kde(grid_points)

    threshold = np.percentile(densities, threshold_percentile)
    low_mask = densities < threshold

    # Filter to within data extent
    center = points_2d.mean(axis=0)
    max_dist = np.max(np.linalg.norm(points_2d - center, axis=1)) * 0.8

    gaps = []
    low_points = grid_points[:, low_mask].T
    for point in low_points:
        if np.linalg.norm(point - center) < max_dist:
            density = float(kde(point.reshape(2, 1))[0])
            gaps.append({
                "x": float(point[0]),
                "y": float(point[1]),
                "z": 0.0,
                "radius": float(0.5 + (1 - density / threshold) * 1.5),
                "density": density,
            })

    gaps.sort(key=lambda g: g["density"])
    return gaps[:max_gaps]
