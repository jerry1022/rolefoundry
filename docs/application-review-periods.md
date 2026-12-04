# Application review periods

The private outcomes page can review all retained history or a bounded application cohort. Presets cover the last 14, 30 or 90 UTC calendar days, including today. Custom start and end dates are inclusive. A selected preset keeps its displayed bounds until the user chooses another range; refreshing records does not silently shift it.

The cohort uses the first recorded Applied event for each retained application cycle. Replies, subsequent interviews and offers remain the outcomes recorded for that cohort, including outcomes reported after the selected end date. This is not a count of interviews or replies that occurred within the date window, and it does not infer an employer's decision or response time.

Statistics separate records outside the period, records with an unusable Applied timestamp and records with no Applied event. Unknown replies remain outside the known-reply denominator. Rates still require at least ten relevant records, and comparisons do not establish that a resume or channel caused an outcome. An empty cohort has an explicit message and a way to widen the range.

The API returns every retained owned application cycle, within the existing 500-record account cap; there is no hidden results-page limit in the outcomes aggregation. Deleted history is unavailable. Filtering is local to the open page and performs no writes. The record editor continues to list all retained records, and changing review dates preserves its unsaved draft. Confirmed owner changes or authorization loss reset the review period along with the private workspace. Dates and private identifiers are not placed in URLs or automatic browser storage.

Unit coverage checks UTC boundaries, timezone offsets, leap dates, invalid/reversed bounds and cohort exclusions. Local Supabase browser coverage checks real recorded Applied dates, sample counts, editor scope, empty periods, all-history recovery, three-language mobile accessibility, no writes and owner-switch reset.
