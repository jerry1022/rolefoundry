# Follow-up calendar reminders

An owner can download any open follow-up from the application tracker as a single `.ics` event, then import it into their preferred calendar. English, Traditional Chinese and Japanese UI are supported. The reminder preserves the due instant in UTC and the calendar displays it in the recipient device's timezone.

The file includes only the selected follow-up title, company, role title and due time, with a short personal-reminder description. Application notes, contact information, confirmation references, resume details and other follow-ups are excluded. This is an explicit local download: no calendar account is connected, invitations are not sent, and changes or completion in RoleFoundry do not synchronize previously imported copies. Calendar applications decide their own notification defaults.

The event is instantaneous and transparent to avoid inventing a meeting duration or blocking availability. Stable UID and sequence values identify subsequent exports, but whether a repeat import updates or duplicates an event depends on the calendar application. The `PRIVATE` classification is a display hint, not encryption; the export has ordinary file contents described in the UI.

The existing command-center bulk calendar export retains its fifteen-minute alarm. Both entry points share the serializer and preserve the same follow-up UID, so clients can recognize a repeated reminder across those exports.

The serializer follows [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545): CRLF framing, text escaping, UTC date-times and 75-octet UTF-8 line folding without splitting code points. Unit tests cover timezone equivalence, Unicode, content injection, completion and metadata minimization. The real mobile tracker integration downloads a saved reminder and checks its content and UTC time.
