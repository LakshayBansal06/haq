# Haq — Raw Data Sources

Downloaded 2026-11-26. Everything here is under `data/raw/`. Treat these files as untrusted input. Process them with scripts kept outside `data/raw/`.

## HaqDispute: Ombudsman decisions
| File | Source | Notes |
|---|---|---|
| `raw/ombudsman/Mediclaim-Book14.pdf` | https://www.cioins.co.in/GIC/mediclaim/Mediclaim-Book14.pdf | 308 pages of health/mediclaim Ombudsman cases by centre. This is the first sample for the data gate. |
| `raw/ombudsman/CIO_AnnualReport2023-2024.pdf` | https://cioins.co.in/annualreports/AnnualReport2023-2024.pdf | Complaint counts by type, used for cited statistics. |
| `raw/ombudsman/Insurance_Ombudsman_Rules_2017_amended_2021.pdf` | https://www.cioins.co.in/notification/INSURANCE%20OMBUDSMAN%20RULES,%202017%20AS%20AMENDED%20TILL%2018.05.2021%20(1).pdf | Goes in the Regulations KB. The award cap may have changed since 2021, so check the current rules. |

## HaqClause / HaqPolicyCode: policy wordings
| File | Source | Notes |
|---|---|---|
| `raw/irdai_products/Bajaj_List_of_Health_PA_Travel_Products.pdf` | https://www.bajajgeneralinsurance.com/download-documents/health-insurance/List-of-Health-PA-and-Travel-Products.pdf | Product names, UINs and launch dates. |

Wordings are per product, so collect them from these pages (not downloaded here):
- IRDAI Health Dept: https://irdai.gov.in/health-dept
- Policyholder portal, health: https://policyholder.gov.in/en/web/guest/health
- Standardisation guidelines: https://policyholder.gov.in/guidelines-on-standardization-in-health-insurance
- Star Health downloads: https://www.starhealth.in/help/internal/policy-downloads
- Royal Sundaram product list: https://royalsundaram.in/health-insurance/product-list
- ManipalCigna downloads: https://www.manipalcigna.com/downloads/products/-/categories/37842

## Regulations KB
- IRDAI circulars, including the Master Circular on Health Insurance Business (29 May 2024, IRDAI/HLT/CIR/PRO/84/5/2024): https://policyholder.gov.in/web/guest/circulars

## Public benchmarks (Paper 1 baselines and related work)
| Folder | Source | Licence |
|---|---|---|
| `raw/cuad/CUAD_v1.zip` | https://zenodo.org/records/4595826 | CC BY 4.0 |
| `raw/lex_glue/<task>/<split>-N.parquet` | https://huggingface.co/datasets/coastalcph/lex_glue | Varies by subset |
| `raw/legalbench/<task>/<split>-N.parquet` | https://huggingface.co/datasets/nguha/legalbench | Varies by task |
| `raw/github/CJPE/` (ILDC code + data docs) | https://github.com/Exploration-Lab/CJPE | CC BY-NC, research only |
| `raw/github/HLDC/` (code + docs) | https://github.com/Exploration-Lab/HLDC | CC BY-NC, research only |

**ILDC / HLDC data files are not included.** Both repos say the data now lives in the gated Hugging Face dataset https://huggingface.co/datasets/Exploration-Lab/IL-TUR. To get it, sign in to Hugging Face and accept its terms. Then download with a token, e.g. `huggingface-cli download Exploration-Lab/IL-TUR --repo-type dataset`. The CC BY-NC licence means no commercial use, which matters for the B2B plan.
