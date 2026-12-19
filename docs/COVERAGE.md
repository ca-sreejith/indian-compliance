# Coverage and evidence

Research recorded on 5 December 2026 IST. “Verified” means that the specific provision and formula were checked against the linked official material during implementation. Independent professional review is pending. Period coverage in the engine is separate from a statute’s legal effective date.

| Scope | Evidence | Implemented | Pending |
| --- | --- | --- | --- |
| CBIC / GSTN | [CGST Rules, Rules 59 and 61](https://cbic-gst.gov.in/pdf/amended-01012022-CGST-Rules-2017-Part-A.pdf#page=71), [GSTN Welcome Kit, due-date table](https://tutorial.gst.gov.in/downloads/news/welcome_kit_for_new_taxpyers.pdf#page=20) | GSTR-1 monthly and quarterly. GSTR-3B monthly and separate 22nd/24th QRMP groups based on principal place of business. | Composition, ISD, TDS/TCS, nonresident, PMT-06, special returns and most relief history. |
| GST historical orders | [01/2025–Central Tax](https://gstcouncil.gov.in/sites/default/files/2025-01/01-2025-ct-eng.pdf#page=1), [02/2025–Central Tax](https://www.gstcouncil.gov.in/sites/default/files/2025-01/02-2025-ct-eng.pdf#page=1) | December 2024 and October–December 2024 GSTR-1 and GSTR-3B extensions. Original and extended dates remain separate. | Remaining national and regional extensions. |
| Ministry of Corporate Affairs | [Companies Act, 2013](https://www.indiacode.nic.in/bitstream/123456789/2114/5/A2013-18.pdf), [General Clauses Act, §9](https://www.indiacode.nic.in/bitstream/123456789/2328/1/A1897-10.pdf) | Section 12(1), establish and maintain registered office. Section 139(6), board appointment of first auditor, with government-owned or controlled companies excluded from that event rule. | Office verification and change forms, member and government-company auditor pathways, remaining company and LLP requirements. |
| FSSAI | [Official order quoting regulation 2.1.13(1)](https://fssai.gov.in/upload/advisories/2022/06/629cbbf413763Order_Extension_Annual_Return_05_06_2022-compressed.pdf#page=4), [May 2026 bulletin](https://www.fssai.gov.in/upload/uploadfiles/files/FSSAI%20Bulletin%20May%202026.pdf#page=3) | Standard Form D-1 deadline for licensed food manufacturers/importers. | Regional relief, renewal/expiry, exemptions and other food-business duties. |
| Kerala Labour Commissionerate | [Kerala Shops and Commercial Establishments Act, §5A](https://lc.kerala.gov.in/images/pdf/ksce.pdf#page=16), [official FAQ](https://lc.kerala.gov.in/sites/default/files/inline-files/FAQ%20under%20Kerala%20Shops%20and%20Commercial%20Establishments%20Act.pdf#page=1) | Registration for a covered establishment beginning work. User input confirms Act coverage. | Section-level exemption logic, renewals, other labour duties, municipal and panchayat tax and licensing. |
| LLP | [LLP Act, §35](https://www.indiacode.nic.in/bitstream/123456789/2023/1/A2009-06.pdf#page=16), [MCA Form 11 instructions](https://www.mca.gov.in/content/dam/mca/mca-forms-instruction-kit/Instruction%20Kit_LLP%20Form%20No.%2011_clean%20copy.pdf#page=12) | Form 11 standard deadline after 31 March close. | First-year applicability depends on facts. Form 8 and other LLP filings pending. |
| DGFT | [Foreign Trade Policy 2023, paragraph 2.05(d)–(e)](https://content.dgft.gov.in/Website/dgftprod/61d61bc2-272e-4880-b96c-c8f685a3b244/Foreign%20Trade%20Policy%202023.pdf#page=26) | Annual IEC update or confirmation by the end of June. | Other IEC and customs obligations and historical relief. |
| RBI | [Published RSS directory](https://www.rbi.org.in/Scripts/rss.aspx) | Notification and press-release metadata. | FEMA/RBI statutory calculations, supersession chains beyond metadata corrections and historical backfill before the first check. |
| Other central frameworks | Research inventory pending | None | Income-tax transition, EPF/ESI and labour-code transition, MSME, AS/Ind AS, audit, SEBI, customs, ICEGATE and FCRA. |
| States and local bodies | Research inventory pending | Kerala record above | All other states/UTs and all municipal/panchayat-specific rules. |
| Industries | Research taxonomy below | Selected cross-industry GST and food-manufacturing/import obligations | Restaurants/cafés, hotels, exporters/importers, manufacturing, e-commerce, real estate/RERA, construction, healthcare, pharma, financial services/NBFC, jewellery, education, charities, IT/software and retail/wholesale need sector-specific inventories. |

## Common classification

The denominator is the 17 named industries in the catalog. The test is whether more than 60% of those industries can be subject to the rule under its stated registration and filing regime, based on legal scope. The five GST records are classified as common because Rules 59 and 61 and the GSTN table organise these duties by filer regime and, for QRMP GSTR-3B, principal place of business. Monthly and quarterly regimes are alternatives for a given period. Composition, nonresident, ISD and other special categories are outside the relevant regular-filer records. Industry-specific GST exceptions and wider relief remain pending. No filer incidence or market-share data is used.

## Source monitoring register

| Endpoint | Method | Status |
| --- | --- | --- |
| [RBI notifications RSS](https://rbi.org.in/notifications_rss.xml) | Official public subscription endpoint | Live import validated, 10 entries in first sample |
| [RBI press releases RSS](https://rbi.org.in/pressreleases_rss.xml) | Official public subscription endpoint | Live import validated, 10 entries in first sample |
| [GST Council notification index](https://gstcouncil.gov.in/en/cgst-tax-notification) | Public index sampled | Adapter pending. The sampled index did not expose explicit publication dates for the selected records. |
| Income Tax, CBIC, GSTN, MCA, labour, FSSAI, DGFT, Kerala and other authorities | Source-by-source discovery pending | No automatic coverage |

The feed stores public metadata only. A failed fetch preserves the last success and existing archive. Candidate labels are based on notice titles and require review against the actual instrument.

## Beta candidate additions (5 December 2026)
- [Rule 218](https://www.incometaxindia.gov.in/w/rule-218-1) and [official transition FAQ](https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tax-payments-faq): ordinary TDS/TCS payment, non-government March exception and government challan payments. Special cases excluded explicitly.
- [Section 408](https://wmstatic-prd.incometaxindia.gov.in/web/guest/w/section-408-6) and [sections 403–405](https://www.incometaxindia.gov.in/documents/d/guest/income_tax_act_2025_as_amended_by_fa_act_2026-pdf#page=509): four advance-tax instalments, ₹10,000 threshold, senior resident exemption and presumptive exception.
- GSTN due-date table: GSTR-6, GSTR-7, GSTR-8, CMP-08. Rule 80 and Notification 15/2025: GSTR-9 and 9C standard December deadline and eligibility conditions. Wider relief history and other statutory rules remain pending.

## Monitoring status — Phase 1, 19 December 2026
RBI notifications, RBI press releases and SEBI publications remain active. CBDT circulars, notifications and press releases are deliberately paused after a verified HTTP 403 response. No automatic Income Tax extension monitoring is claimed; users must check official notices. Existing Income Tax statutory rules are retained. GST and MCA monitoring and nationwide statutory coverage remain incomplete. Historical coverage and evidence above are preserved as research snapshots.

## Phase 2 statutory expansion — 19 December 2026
14 new agent-checked records (64 total). Income Tax period coverage begins 1 April 2026; other new records start with December 2026 periods/events rather than claiming verified historical completeness. These are standard deadlines, not guarantees against later relief. All records link to exact primary evidence; no independent reviewer is recorded.
| Scope | Added | Primary evidence |
| --- | --- | --- |
| Income Tax | Forms 131, 132, 133; section 172 Form 48 | [Rule 215 certificates](https://www.incometaxindia.gov.in/documents/d/guest/fn-130-131-132-133), [Form 48 FAQ](https://www.incometaxindia.gov.in/documents/d/guest/form-48-faqs#page=1) |
| MCA | MGT-14 reportable special resolution | [Companies Act, section 117](https://www.indiacode.nic.in/bitstream/123456789/2114/5/A2013-18.pdf#page=78) |
| LLP | Initial and amended agreement Form 3; partner appointment/cessation and name/address change Form 4 | [MCA incorporation guidance](https://www.mca.gov.in/LLP/pdf/HowToIncorporateLLP.pdf#page=3), [Form 4 instruction kit](https://www.mca.gov.in/content/dam/mca-aem-forms/instructionkits/Instruction%20Kit_LLP_Form_No_%204.pdf#page=3) |
| MSME | Half-yearly MSME Form I, both periods; only qualifying pending payments | [2019 order](https://www.mca.gov.in/Ministry/pdf/MSMESpecifiedCompanies_22012019.pdf#page=4), [2024 amendment](https://www.mca.gov.in/bin/dms/getdocument?mds=5d6WlpyCZCPzZo0CHi%252B7oA%253D%253D&type=open#page=5) |
| FEMA | FC-GPR and LLP-I | [RBI list of returns](https://www.rbi.org.in/Scripts/BS_ListOfAllReturns.aspx) |
| GST | Standard section 45 GSTR-10 post-cancellation route; input later of dates | [CGST Act section 45](https://www.indiacode.nic.in/indiacode/bitstream/123456789/15689/1/A2017-12.pdf#page=51), [GSTN FAQ](https://tutorial.gst.gov.in/userguide/returns/FAQs_GSTR-10.htm) |
Pending: EPF/ESI current contribution scheme and regulation transition; old date sources exist but current transitional applicability is not established. Kerala renewals and professional tax require current legislation and local-scope/expiry logic; other states, local bodies, SEBI, AS/Ind AS and remaining sectors remain pending. Historical Income Tax rules and broader extensions are not backfilled. CBDT automatic feed remains paused per Phase 1.
