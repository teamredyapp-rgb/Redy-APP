# body_male.npz

The left half of the body that every muscle in `assets/models/body.glb` is cut from.

- **Source:** the object `GEO-body_male_realistic` in Blender Studio's Human Base Meshes bundle, version 1.4.1 (`human_base_meshes_bundle.blend`).
- **Where to get it:** https://www.blender.org/download/demo-files/ under Asset Bundles > Human Base Meshes.
- **Licence:** CC0 (public domain dedication), as stated by Blender on that page and in its asset bundle release notes. No credit is required. Re-check the licence on the download page before shipping if the bundle version changes.
- **How this file was made:** `prepare_body.py`, from the bundle downloaded on 2026-12-10. It takes the mesh at multires level 2, scales it to 1.80 m, puts the feet at Y = 0, and keeps the left half cut exactly on the centre line.

The bundle itself (48 MB) is not in the repo. To rebuild this file:

    & "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P scripts/blender/prepare_body.py -- <path to human_base_meshes_bundle.blend>
