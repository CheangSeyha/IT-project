# User acceptance testing (UAT): plan, scripts and results

Task T84 · Story PB-16 · Prepared 16 Dec 2026 by Luy Lyhor (QA) · Status: **ready to run, no sessions held yet**

## 1. Goal

Find out whether real students, teachers and career staff can use OpportunityHub to do their main tasks **without help**, and fix the biggest problems before the final demo.

**Pass rule (from PB-16):** at least 5 participants, at least 1 of them a teacher, and the top 5 problems found are logged as issues and fixed before the review.

**What we measure:**

| Measure | How | Target |
| --- | --- | --- |
| Task success | Done without help = success; done with a hint = partial; gave up = fail | 80% of tasks succeed |
| Ease of each task | Participant rates 1 (very hard) to 7 (very easy) right after the task | Average 5.5 or more |
| Overall usability | System Usability Scale (SUS), 10 questions at the end, scored 0 to 100 | 68 or more (the usual "above average" line) |
| Problems | Everything a participant struggles with, rated by severity (section 7) | No open Critical or High problems at the demo |

## 2. Participants

Recruit **7**, so that 5 still take part if 2 cancel.

| ID | Role | Who | Booked for | Done |
| --- | --- | --- | --- | --- |
| P1 | Student | ITC student, year 3 to 5 | | ☐ |
| P2 | Student | ITC student, year 1 to 2 | | ☐ |
| P3 | Student | Student from another faculty or university | | ☐ |
| P4 | Student | Student who mostly uses a phone | | ☐ |
| P5 | Teacher | ITC lecturer | | ☐ |
| P6 | Staff | Career or student-affairs staff member | | ☐ |
| P7 | Student (spare) | Any student | | ☐ |

**Rules:**
- Not on the project team, and has not used OpportunityHub before.
- At least 1 session in Khmer, and at least 1 on a phone.
- Write only the ID in the results. Don't record names, emails or photos of faces.

## 3. Setup before each session

1. Use the **deployed site** (PB-14). If it isn't ready, use a laptop running the app with `docker compose up`. Write down which one you used.
2. Students sign up themselves during the test (task S1). Teachers and staff also sign up themselves, then an admin approves them. Before the session, open the admin console in a second tab, signed in as admin, so you can approve them during the test.
3. Email codes: if SMTP isn't set up, the sign-up code is printed in the backend log. Read it out to the participant when they reach that step, and note it as a hint.
4. Check that at least 10 open listings exist, including jobs, internships and scholarships.
5. Have ready: this script, the results sheet (section 8), a timer, and the SUS form (section 6).
6. One person runs the session (the moderator) and one takes notes. Sessions last about 30 minutes.

## 4. Session script (moderator reads this)

> Thank you for helping. We are testing the website, not you. There are no wrong answers: if something is hard, that is the website's fault and exactly what we need to know.
>
> Please think aloud: say what you are looking for, what you expect, and what surprises you. I can't help with the tasks, but you can stop at any time.
>
> We will only write notes. We won't record your name or your face. Is that OK?

Wait for a clear "yes" before starting. Then give one task at a time, reading it exactly as written. After each task, ask: **"How easy was that, from 1 (very hard) to 7 (very easy)?"**

When they get stuck: wait 30 seconds, then ask "What are you looking for?". Give a hint only after 2 minutes, and mark the task "partial".

## 5. Tasks

### Students (P1 to P4, P7)

| # | Task, read to the participant | Success means |
| --- | --- | --- |
| S1 | "Create a student account with your own email, and confirm it." | Account made and email verified |
| S2 | "Fill in your profile: your field of study, your education level and 3 skills." | Profile saved with field, level and skills |
| S3 | "Find an internship in Phnom Penh that is still open." | Opens a matching internship using search or filters |
| S4 | "How well does that internship match you, and which skill are you missing?" | Reads the match score and names a missing skill |
| S5 | "Save 2 opportunities you like so you can find them later." | 2 bookmarks saved |
| S6 | "You have just applied to one of them. Record that on the site." | The listing shows "Applied" in My applications |
| S7 | "Find a scholarship to study abroad, and tell me its deadline." | Says the correct deadline |
| S8 | "Make the site email you when new jobs or scholarships match you." | Alert settings saved with email on |
| S9 | "Switch the site to Khmer, then back to English." | Language changes both ways |

### Teacher (P5)

| # | Task | Success means |
| --- | --- | --- |
| T1 | "Create an account as a teacher." (Moderator approves it as admin in Admin console → Account Requests.) "Now sign in again and open your teacher page." | Teacher page opens after approval |
| T2 | "Post a training opportunity for your students, with a deadline next month." | The listing appears in My postings as "Waiting for admin review" |
| T3 | "You made a typo. Change the title of that posting." | The title is updated |
| T4 | "Your post shows 'Waiting for admin review'." (Moderator approves it as admin in Post Reviews.) "Now find it in Explore." | Pending badge shown; after approval the posting is found in the catalogue |
| T5 | "Delete the posting you made in T2." | Deleted after the "Are you sure?" dialog |

### Staff (P6)

| # | Task | Success means |
| --- | --- | --- |
| F1 | "Create an account as career staff." (Moderator approves it in Account Requests.) "Then open your staff page." | Staff page opens after approval |
| F2 | "Post a job opening from a partner company." | The listing appears in My postings |
| F3 | "Which opportunity have students looked at most this month, and what do they search for most?" | Names both from the Analytics page |
| F4 | "Find the listing you posted as a student would see it, and check it looks right." | Opens it in the public catalog |

## 6. End of session

**SUS:** the participant answers each statement from 1 (strongly disagree) to 5 (strongly agree).

1. I think I would like to use this website often.
2. I found the website unnecessarily complex.
3. I thought the website was easy to use.
4. I think I would need help from a technical person to use this website.
5. I found the parts of this website worked well together.
6. I thought there was too much inconsistency in this website.
7. I think most people would learn to use this website very quickly.
8. I found the website very awkward to use.
9. I felt very confident using the website.
10. I needed to learn a lot of things before I could use this website.

**Scoring:** for questions 1, 3, 5, 7 and 9, take the answer minus 1. For questions 2, 4, 6, 8 and 10, take 5 minus the answer. Add the ten numbers and multiply by 2.5, which gives a score from 0 to 100.

**Then ask 3 open questions:**

1. "What did you like most?"
2. "What was most annoying or confusing?"
3. "Would you use this instead of Facebook groups or Telegram channels to find opportunities? Why or why not?"

## 7. Rating problems

| Severity | Meaning | Action |
| --- | --- | --- |
| Critical | Participant could not finish a main task, or lost data | Fix before the demo |
| High | Finished only with a hint, or took more than twice as long as expected | Fix before the demo |
| Medium | Finished, but was confused or made an error and recovered | Fix if there's time; otherwise backlog |
| Low | Wording, look or a small annoyance | Backlog |

Log each problem as a GitHub issue titled `UAT: <short problem>`, with the label `uat` and the participant IDs who hit it. Count it once, however many participants hit it.

## 8. Results (fill in during the sessions)

**Sessions:**

| ID | Role | Date | Device and language | Site (deployed or local) | Moderator | SUS |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Student | | | | | |
| P2 | Student | | | | | |
| P3 | Student | | | | | |
| P4 | Student | | | | | |
| P5 | Teacher | | | | | |
| P6 | Staff | | | | | |
| P7 | Student | | | | | |

**Tasks:** write ✓ (success), ~ (partial) or ✗ (fail), then the ease rating, for example `✓ 6`.

| Task | P1 | P2 | P3 | P4 | P7 | Success rate | Average ease |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 Sign up and verify | | | | | | | |
| S2 Profile | | | | | | | |
| S3 Find internship | | | | | | | |
| S4 Match score | | | | | | | |
| S5 Bookmark 2 | | | | | | | |
| S6 Record applied | | | | | | | |
| S7 Scholarship deadline | | | | | | | |
| S8 Email alerts | | | | | | | |
| S9 Khmer and back | | | | | | | |

| Task | P5 (teacher) | | Task | P6 (staff) |
| --- | --- | --- | --- | --- |
| T1 Sign up, approval | | | F1 Sign up, approval | |
| T2 Post | | | F2 Post | |
| T3 Edit | | | F3 Analytics | |
| T4 Find own posting | | | F4 Public view | |
| T5 Delete | | | | |

**Problems found:**

| # | Problem | Task | Participants | Severity | Issue | Fixed? |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |

**Quotes worth keeping** (with participant ID):

-

## 9. Summary (write after the last session)

- **Participants:** _ in total (_ students, _ teacher, _ staff). PB-16 needs at least 5, including 1 teacher.
- **Task success:** _% (target 80%).
- **Average ease:** _ out of 7 (target 5.5).
- **Average SUS:** _ (target 68).
- **Top 5 problems and their fixes:**
- **Decision:** accept PB-16 as done, or name what is still missing.

## 10. Timeline

| When | What | Who |
| --- | --- | --- |
| By 18 Dec | Recruit and book 7 participants | Luy Lyhor |
| After PB-14 deploys | Do a practice session with a teammate and fix this script | Luy Lyhor + 1 teammate |
| Sessions (2 to 3 days) | Run the 5 to 7 sessions | Moderator + note-taker |
| Day after the last session | Fill in the summary; log issues; pick the top 5 | Luy Lyhor |
| Before the sprint review | Top 5 fixed and checked again | Team |
