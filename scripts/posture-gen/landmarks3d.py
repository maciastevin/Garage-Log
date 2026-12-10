"""Body-surface vertices of the MakeHuman base mesh (helper geometry left out). The true tragus, C7 and nose points
are fixed vertices of this surface: see gen_batch.py."""
import numpy as np
from mhmodel import V0, FGROUPS, FACES

BODY = np.zeros(len(V0), bool)
for f, g in zip(FACES, FGROUPS):
    if g == "body":
        BODY[f] = True
