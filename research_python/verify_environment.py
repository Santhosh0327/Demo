import sys
import platform
import numpy as np
import scipy
import pandas as pd
import sklearn
import matplotlib

print("=== PYTHON ENVIRONMENT VERIFICATION ===")
print(f"Python Version: {sys.version}")
print(f"Platform: {platform.platform()}")
print(f"NumPy: {np.__version__}")
print(f"SciPy: {scipy.__version__}")
print(f"Pandas: {pd.__version__}")
print(f"Scikit-Learn: {sklearn.__version__}")
print(f"Matplotlib: {matplotlib.__version__}")
print("Status: ALL REQUIRED PACKAGES VERIFIED AND OPERATIONAL")
