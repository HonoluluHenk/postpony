# Spec Delta

## MODIFIED Requirements

### Requirement: Feed text is in the downloader's Locale

The event title SHALL name the two teams ("Postponement: Thun vs Ostermundigen" / "Verschiebung: Thun gegen Ostermundigen") and the first description line SHALL give the original date, both in the Locale of the request that downloaded the feed.

#### Scenario: German download

- **WHEN** the feed is requested with the Locale de-CH
- **THEN** the event title is "Verschiebung: Thun gegen Ostermundigen" and the description's first line starts with "Ursprünglicher Termin:"
