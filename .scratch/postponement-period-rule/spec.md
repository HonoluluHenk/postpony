# league-rules: date offset for postponements

Status: needs-grilling

## Problem Statement

In PostPony, there are two date offsets for postponing dates:

1. The **eligibility offset**: this offsets tells us which game is eligibile for postponement at all - *relative to the current date*. The offset are games up to one week in the past and up to the indefinite future.
2. The **postponement offsets**: this offset tells us how far into the past / future *relative to the original date* a postponement is possible. Currently, it is allowed to postpone a match half a year into the past (down to the current date) and 4 weeks into the future.

We are not sure yet if the aforementioned names sute their purpose, we might want to find better names.
