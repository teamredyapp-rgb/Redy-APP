-- The rules of migrations 004 and 006 to 010, each from both sides: what is refused and what works.
-- run.mjs runs this after the backend tests. It needs the owner of the database, to move clocks.
-- It is one transaction that ALWAYS ends in an error, so nothing is kept.
-- Read the result in the error text: every line must say ok. INFO lines are no rule, only good to know.
--
-- How to read the steps:
--   link s1 ana ben       ana starts Link Up s1 and ben joins it
--   save ana ben          each of them saves a workout now: Bench Press, 95 lb x 8
--   finish s1 ana ben     their phones report that they finished (and 5 records each, which must not count)
--   ana | 150 | what | SQL      as ana, on her phone: the SQL must give 150. "refused" = no permission
--   nobody | ...                signed out
--   db | ...                    as the owner of the database: moves a clock, or looks at what was stored
--   {ana} is her id, [s1] that Link Up, LIFT(90) a Bench Press of 90 lb x 8
--   ZONE is a time zone where it is another day than in UTC, LATE one where it is 00:10 now
--   UTCDAY is the start of today in UTC, MONDAY(-720) the start of this week 720 minutes behind UTC
DO $check$
DECLARE
  steps text := $steps$
# Catch-up (claim_recent_linkup_xp): you finish and leave first, your partner finishes later
link a1 ana ben
save ana
finish a1 ana
ana | 0 | you finish first | SELECT claim_linkup_xp([a1], 0)
ana | 0 | catch-up while your partner is still lifting | SELECT claim_recent_linkup_xp(0)
save ben
finish a1 ben
ana | 150 | catch-up after your partner finished | SELECT claim_recent_linkup_xp(0)
ana | 0 | catch-up again | SELECT claim_recent_linkup_xp(0)
ana | 0 | the summary again | SELECT claim_linkup_xp([a1], 0)
ben | 150 | your partner, also through catch-up | SELECT claim_recent_linkup_xp(0)
db | 0 0 | it takes the day you finished (days from today, both of you) | SELECT string_agg((paid_on - UTCDAY::date)::text, ' ') FROM linkup_workouts WHERE session_id = [a1]
# Catch-up: a third person finishes after you were already paid
db | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) VALUES ({cam}, 'Before', LIFT(90), now() - interval '1 day'), ({eli}, 'Before', LIFT(90), now() - interval '1 day')
link b1 cam dee eli
save cam dee
finish b1 cam dee
cam | 200 | two of three finished: 150, and 50 for your record. No Double PR, no full squad | SELECT claim_linkup_xp([b1], 0)
cam | 0 | catch-up while the third is still lifting | SELECT claim_recent_linkup_xp(0)
db | false | the Link Up is still open | SELECT status = 'ended' FROM linkup_sessions WHERE id = [b1]
save eli
finish b1 eli
cam | 175 | the third finishes with a record: Double PR 100 and full squad 75 | SELECT claim_recent_linkup_xp(0)
cam | 0 | catch-up again | SELECT claim_recent_linkup_xp(0)
db | true | the Link Up is closed | SELECT status = 'ended' FROM linkup_sessions WHERE id = [b1]
db | 1 | it still takes one day | SELECT count(paid_on) FROM linkup_workouts WHERE user_id = {cam}
# Catch-up: the third finishes the day after you were paid
link b2 fay gus hal
save fay gus
finish b2 fay gus
fay | 150 | paid yesterday, for two of three | SELECT claim_linkup_xp([b2], 0)
db | | | UPDATE linkup_workouts SET counted_at = counted_at - interval '1 day', paid_on = paid_on - 1 WHERE session_id = [b2]
db | | | UPDATE linkup_members SET finished_at = finished_at - interval '1 day' WHERE session_id = [b2]
save hal
finish b2 hal
fay | 75 | the third finishes today: full squad | SELECT claim_recent_linkup_xp(0)
db | -1 | it stays on the day it was paid for | SELECT paid_on - UTCDAY::date FROM linkup_workouts WHERE user_id = {fay}
link b3 fay ivy
save fay ivy
finish b3 fay ivy
fay | 150 | so the Link Up of today still pays | SELECT claim_linkup_xp([b3], 0)
# Catch-up: you finish at 23:50 and your partner at 00:10, your time
link c1 jon kim
save jon
finish c1 jon
jon | 0 | you finish at 23:50 | SELECT claim_linkup_xp([c1], LATE)
db | | | UPDATE linkup_workouts SET counted_at = now() - interval '20 min' WHERE user_id = {jon}
save kim
finish c1 kim
jon | 150 | catch-up at 00:10 | SELECT claim_recent_linkup_xp(LATE)
kim | 150 | your partner | SELECT claim_linkup_xp([c1], LATE)
db | -1 | yours takes the day before midnight | SELECT paid_on - (now() AT TIME ZONE 'UTC' + make_interval(mins => LATE))::date FROM linkup_workouts WHERE user_id = {jon}
db | 0 | your partner's the day after | SELECT paid_on - (now() AT TIME ZONE 'UTC' + make_interval(mins => LATE))::date FROM linkup_workouts WHERE user_id = {kim}
link c2 jon lea
save jon lea
finish c2 jon lea
jon | 150 | so a Link Up after midnight still pays | SELECT claim_linkup_xp([c2], LATE)
link c3 jon lea
save jon lea
finish c3 jon lea
jon | 0 | and a second one after midnight does not | SELECT claim_linkup_xp([c3], LATE)
jon | 0 | not through catch-up either | SELECT claim_recent_linkup_xp(LATE)
# Catch-up: another Link Up was already paid that day
link d1 max ned
save max
finish d1 max
max | 0 | the first one, your partner is still lifting | SELECT claim_linkup_xp([d1], 0)
link d2 max oli
save max oli
finish d2 max oli
max | 150 | a second one the same day is complete first | SELECT claim_linkup_xp([d2], 0)
save ned
finish d1 ned
max | 0 | catch-up when the first one completes: the day is taken | SELECT claim_recent_linkup_xp(0)
ned | 150 | your partner there, whose first it is today | SELECT claim_recent_linkup_xp(0)
db | true | the day belongs to the second one | SELECT session_id = [d2] FROM linkup_workouts WHERE user_id = {max} AND paid_on IS NOT NULL
link d5 una uta
save una
finish d5 una
una | 0 | yesterday: the first one, your partner is still lifting | SELECT claim_linkup_xp([d5], 0)
link d6 una ute
save una ute
finish d6 una ute
una | 150 | yesterday: a second one is paid | SELECT claim_linkup_xp([d6], 0)
db | | | UPDATE linkup_workouts SET counted_at = counted_at - interval '1 day', paid_on = paid_on - 1 WHERE user_id = {una}
save uta
finish d5 uta
una | 0 | today the first one completes: it belongs to yesterday, which is taken | SELECT claim_recent_linkup_xp(0)
# Catch-up: two complete at once. The one you finished first pays
link d3 pam ray
link d4 pam sue
save pam
finish d3 pam
pam | 0 | the first one, your partner is still lifting | SELECT claim_linkup_xp([d3], 0)
save pam
finish d4 pam
pam | 0 | the second one, the same | SELECT claim_linkup_xp([d4], 0)
db | | | UPDATE linkup_members SET finished_at = now() - interval '1 hour' WHERE user_id = {pam} AND session_id = [d3]
save ray sue
finish d3 ray
finish d4 sue
pam | 150 | one of the two | SELECT claim_recent_linkup_xp(0)
db | true | the oldest | SELECT session_id = [d3] FROM linkup_workouts WHERE user_id = {pam} AND paid_on IS NOT NULL
# Catch-up: the 3 days
link e1 pia quin
link e2 rob sam
save pia quin rob sam
finish e1 pia quin
finish e2 rob sam
db | | | UPDATE workout_logs SET logged_at = now() - interval '3 days 10 min' WHERE user_id IN ({pia}, {quin}, {rob}, {sam})
db | | | UPDATE linkup_members SET joined_at = now() - interval '3 days 1 hour', finished_at = now() - interval '3 days' + interval '1 second' WHERE session_id = [e1]
db | | | UPDATE linkup_members SET joined_at = now() - interval '3 days 1 hour', finished_at = now() - interval '3 days' WHERE session_id = [e2]
pia | 150 | you finished 3 days minus one second ago | SELECT claim_recent_linkup_xp(0)
rob | 0 | you finished 3 days ago | SELECT claim_recent_linkup_xp(0)
rob | INFO | the summary of that Link Up still pays then | SELECT claim_linkup_xp([e2], 0)
# Catch-up: nobody asked on the day itself (no signal until the next day)
link e3 tea uma
save tea uma
finish e3 tea uma
db | | | UPDATE workout_logs SET logged_at = now() - interval '1 day' WHERE user_id IN ({tea}, {uma})
db | | | UPDATE linkup_members SET joined_at = now() - interval '25 hours', finished_at = now() - interval '1 day' WHERE session_id = [e3]
tea | 150 | catch-up the day after | SELECT claim_recent_linkup_xp(0)
db | INFO | the day it takes, in days from today (you finished yesterday: -1) | SELECT paid_on - UTCDAY::date FROM linkup_workouts WHERE user_id = {tea}
link e4 tea vic
save tea vic
finish e4 tea vic
tea | INFO | the Link Up of today then pays | SELECT claim_linkup_xp([e4], 0)
# An app from before 010 calls both without a time zone
link f1 wes xia
save wes xia
finish f1 wes xia
wes | 150 | its catch-up | SELECT claim_recent_linkup_xp()
xia | 150 | its summary | SELECT claim_linkup_xp([f1])
db | 0 0 | it goes by the day in UTC | SELECT string_agg((paid_on - UTCDAY::date)::text, ' ') FROM linkup_workouts WHERE session_id = [f1]
link f2 yan zed
link f3 yan zed
link f4 amy bob
link f5 amy bob
save yan zed amy bob
finish f2 yan zed
finish f4 amy bob
zed | . | . | SELECT claim_linkup_xp([f2], 0)
bob | . | . | SELECT claim_linkup_xp([f4], 0)
save yan zed amy bob
finish f3 yan zed
finish f5 amy bob
zed | . | . | SELECT claim_linkup_xp([f3], 0)
bob | . | . | SELECT claim_linkup_xp([f5], 0)
db | | | UPDATE linkup_workouts SET counted_at = UTCDAY + CASE WHEN session_id IN ([f2], [f4]) THEN interval '-1 hour' ELSE interval '2 hours' END WHERE user_id IN ({yan}, {amy})
yan | INFO | old app, Link Ups at 17:00 and 20:00 the same day in Chicago (winter) | SELECT claim_linkup_xp([f2]) || ' and ' || claim_linkup_xp([f3])
amy | 150 and 0 | the new app there | SELECT claim_linkup_xp([f4], -360) || ' and ' || claim_linkup_xp([f5], -360)
# Link Up: who gets it
link g1 cal dot
save cal
finish g1 cal
cal | 0 | your partner has not finished | SELECT claim_linkup_xp([g1], 0)
save dot
cal | 0 | your partner saved a workout but is still lifting | SELECT claim_linkup_xp([g1], 0)
dot | 0 | your partner, who has not finished, asks | SELECT claim_linkup_xp([g1], 0)
finish g1 dot
cal | 150 | your partner finished | SELECT claim_linkup_xp([g1], 0)
eve | 0 | somebody who was not in it | SELECT claim_linkup_xp([g1], 0)
link g2 eve
save eve
finish g2 eve
eve | 0 | a Link Up on your own | SELECT claim_linkup_xp([g2], 0)
db | false | and it stays open for a partner | SELECT status = 'ended' FROM linkup_sessions WHERE id = [g2]
link g3 fox gil
save gil
fox | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) VALUES ({fox}, 'No sets', '[{"name":"Bench Press","sets":[]}]', now() - interval '1 min')
finish g3 fox gil
gil | 0 | a partner's workout without a single set | SELECT claim_linkup_xp([g3], 0)
save fox
finish g3 fox
gil | 150 | with sets | SELECT claim_linkup_xp([g3], 0)
fox | 150 | and that partner | SELECT claim_linkup_xp([g3], 0)
fox | 1 rows | changing the workout afterwards | UPDATE workout_logs SET sets_detail = LIFT(500) WHERE workout_name = 'Check'
fox | 0 | earns nothing more | SELECT claim_linkup_xp([g3], 0)
link g4 abe abi
link g5 ace adi
link g6 aja ali
save abe ace aja
abi | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({abi}, 'x', '{"name":"Bench Press"}')
adi | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({adi}, 'x', '[1, null, {"name":5,"sets":[{"reps":"8"}]}, {"name":"Row","sets":"x"}]')
ali | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({ali}, 'x', '[7, {"name":"Row","sets":[null, "x", {"weight":"-1e99","reps":{}}]}]')
finish g4 abe abi
finish g5 ace adi
finish g6 aja ali
abe | 0 | a partner's workout that is not a list | SELECT claim_linkup_xp([g4], 0)
ace | 0 | a list without one lift that has sets | SELECT claim_linkup_xp([g5], 0)
aja | 150 | one real set between nonsense | SELECT claim_linkup_xp([g6], 0)
# Link Up: which saved workout counts
link h1 han ian
link h2 jan kai
link h3 leo mia
save ian kai mia
han | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) VALUES ({han}, 'x', LIFT(95), now() - interval '59 min')
jan | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) VALUES ({jan}, 'x', LIFT(95), now() - interval '61 min')
leo | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) VALUES ({leo}, 'x', LIFT(95), now() + interval '1 min')
finish h1 han ian
finish h2 jan kai
finish h3 leo mia
han | 150 | saved 59 minutes before you joined (a phone clock that is behind) | SELECT claim_linkup_xp([h1], 0)
jan | 0 | saved 61 minutes before you joined | SELECT claim_linkup_xp([h2], 0)
leo | 0 | saved after you finished | SELECT claim_linkup_xp([h3], 0)
link h4 nia ora
link h5 nia pat
save nia ora pat
finish h4 nia ora
finish h5 nia pat
nia | 150 | one workout, the first Link Up | SELECT claim_linkup_xp([h4], 0)
nia | 0 | the same workout in a second one, on another day | SELECT claim_linkup_xp([h5], ZONE)
save nia
finish h5 nia
nia | 150 | a workout of its own, on another day | SELECT claim_linkup_xp([h5], ZONE)
# Link Up: what is a record
db | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) SELECT p, 'Before', LIFT(95), now() - interval '1 day' FROM unnest(ARRAY[{quy}, {ros}, {sid}, {tim}, {uli}, {ula}]) p
link i1 quy ros sid tim uli ula
quy | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({quy}, 'the same weight', LIFT(95))
ros | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({ros}, 'half a pound more', LIFT(95.5))
sid | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({sid}, 'more, but no rep', '[{"name":"Bench Press","sets":[{"weight":"95","reps":"8"},{"weight":"200","reps":"0"}]}]')
tim | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({tim}, 'more on the right side only', '[{"name":"Bench Press","unilateral":true,"sets":[{"weight":"90","reps":"8","r_weight":"100","r_reps":"8"}]}]')
uli | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({uli}, 'the name in other letters', '[{"name":" bench PRESS ","sets":[{"weight":"100","reps":"1"}]}]')
ula | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail) VALUES ({ula}, 'the lift is in it twice', '[{"name":"Bench Press","sets":[{"weight":"100","reps":"8"}]},{"name":"Bench Press","sets":[{"weight":"105","reps":"8"}]}]')
finish i1 quy ros sid tim uli ula
quy | . | . | SELECT claim_linkup_xp([i1], 0)
db | 0 | the same weight as before | SELECT records FROM linkup_workouts WHERE user_id = {quy}
db | 1 | half a pound more | SELECT records FROM linkup_workouts WHERE user_id = {ros}
db | 0 | a heavier set without a rep | SELECT records FROM linkup_workouts WHERE user_id = {sid}
db | 1 | heavier on the right side only | SELECT records FROM linkup_workouts WHERE user_id = {tim}
db | 1 | the same lift in other letters | SELECT records FROM linkup_workouts WHERE user_id = {uli}
db | 1 | the same lift twice in one workout | SELECT records FROM linkup_workouts WHERE user_id = {ula}
db | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) SELECT {van}, 'x', jsonb_agg(jsonb_build_object('name', 'Lift ' || k, 'sets', jsonb_build_array(jsonb_build_object('weight', (100 - d)::text, 'reps', '5')))), now() - make_interval(days => d) FROM generate_series(1, 5) k, generate_series(0, 1) d GROUP BY d
db | | | INSERT INTO workout_logs (user_id, workout_name, sets_detail, logged_at) SELECT {wyn}, 'x', jsonb_agg(jsonb_build_object('name', 'Lift ' || k, 'sets', jsonb_build_array(jsonb_build_object('weight', (100 - d)::text, 'reps', '5')))), now() - make_interval(days => d) FROM generate_series(1, 7) k, generate_series(0, 1) d GROUP BY d
link i2 van xan
link i3 wyn yui
save xan yui
finish i2 van xan
finish i3 wyn yui
van | 400 | five records: 150 and 250. No Double PR, your partner has none | SELECT claim_linkup_xp([i2], 0)
wyn | 400 | seven records pay for five | SELECT claim_linkup_xp([i3], 0)
xan | 150 | your partner, for whom it was the first time | SELECT claim_linkup_xp([i2], 0)
# Link Up: the day stays taken
link j1 zac ada
save zac ada
finish j1 zac ada
zac | 150 | paid | SELECT claim_linkup_xp([j1], 0)
zac | | | DELETE FROM workout_logs
link j2 zac ada
save zac ada
finish j2 zac ada
zac | 0 | after you deleted the workout that was paid | SELECT claim_linkup_xp([j2], 0)
db | | | SELECT delete_user_data({ada})
link j3 zac bea
save zac bea
finish j3 zac bea
zac | 0 | after your partner deleted their account | SELECT claim_linkup_xp([j3], 0)
db | 0 | nothing of that partner is left in the new tables | SELECT count(*) FROM linkup_workouts WHERE user_id = {ada}
link j4 cia dan
save cia dan
finish j4 cia dan
dan | 150 | paid, in a Link Up somebody else started | SELECT claim_linkup_xp([j4], 0)
db | | | SELECT delete_user_data({cia})
link j5 dan eva
save dan eva
finish j5 dan eva
dan | 0 | after the one who started it deleted their account | SELECT claim_linkup_xp([j5], 0)
# Link Up: time zones
link k1 flo gia
link k2 flo gia
link k3 flo gia
link k4 flo gia
save flo gia
finish k1 flo gia
gia | . | . | SELECT claim_linkup_xp([k1], 0)
save flo gia
finish k2 flo gia
gia | . | . | SELECT claim_linkup_xp([k2], 0)
save flo gia
finish k3 flo gia
gia | . | . | SELECT claim_linkup_xp([k3], 0)
save flo gia
finish k4 flo gia
gia | . | . | SELECT claim_linkup_xp([k4], 0)
db | | | UPDATE linkup_workouts SET counted_at = UTCDAY + interval '11 hours' WHERE user_id = {flo}
flo | INFO | four Link Ups at 11:00 UTC, asked as if in UTC, UTC-12, UTC+14 and UTC+14 | SELECT claim_linkup_xp([k1], 0) || ' ' || claim_linkup_xp([k2], -720) || ' ' || claim_linkup_xp([k3], 840) || ' ' || claim_linkup_xp([k4], 840)
flo | 0 0 0 | no fourth day in a time zone that does not exist | SELECT claim_linkup_xp([k4], 2000000000) || ' ' || claim_linkup_xp([k4], -2000000000) || ' ' || claim_linkup_xp([k4], NULL)
link k5 hew ivo
save hew ivo
finish k5 hew ivo
hew | 150 | your partner is paid | SELECT claim_linkup_xp([k5], 0)
hew | | | DELETE FROM linkup_members WHERE session_id = [k5]
ivo | INFO | and then leaves the Link Up: you get | SELECT claim_linkup_xp([k5], 0)
# Daily goals
db | | | INSERT INTO food_logs (user_id, food_name, calories, protein, carbs, fat, meal_type, logged_at) VALUES ({jax}, 'x', 1, 1, 1, 1, 'snack', UTCDAY - interval '1 second'), ({jax}, 'x', 1, 1, 1, 1, 'snack', UTCDAY + interval '1 day')
db | | | INSERT INTO recovery_logs (user_id, sleep_hours, energy_level, soreness, mood, score, logged_at) VALUES ({jax}, 8, 4, 1, 3, 8, UTCDAY - interval '1 second'), ({jax}, 8, 4, 1, 3, 8, UTCDAY + interval '1 day')
db | | | INSERT INTO workout_logs (user_id, workout_name, logged_at) VALUES ({jax}, 'x', UTCDAY - interval '1 second'), ({jax}, 'x', UTCDAY + interval '1 day')
jax | nothing_logged | food: only the last second of yesterday and the first of tomorrow | SELECT claim_daily_goal('nutrition', 0)
jax | nothing_logged | recovery: the same | SELECT claim_daily_goal('recovery', 0)
jax | nothing_logged | training: the same | SELECT claim_daily_goal('training', 0)
db | | | UPDATE food_logs SET logged_at = UTCDAY WHERE user_id = {jax}
db | | | UPDATE recovery_logs SET logged_at = UTCDAY + interval '1 day' - interval '1 second' WHERE user_id = {jax}
db | | | UPDATE workout_logs SET logged_at = UTCDAY WHERE user_id = {jax}
jax | 100 100 100 | the first and the last second of today count | SELECT claim_daily_goal('nutrition', 0) || ' ' || claim_daily_goal('recovery', 0) || ' ' || claim_daily_goal('training', 0)
jax | 0 0 0 | all three again | SELECT claim_daily_goal('nutrition', 0) || ' ' || claim_daily_goal('recovery', 0) || ' ' || claim_daily_goal('training', 0)
jax | | | DELETE FROM workout_logs
save jax
jax | 0 | after deleting that workout and saving another | SELECT claim_daily_goal('training', 0)
db | | | UPDATE xp_logs SET source = 'goal_training:' || to_char(UTCDAY - interval '1 day', 'YYYY-MM-DD') WHERE user_id = {jax} AND source LIKE 'goal_training%'
jax | 100 | paid yesterday, logged again today | SELECT claim_daily_goal('training', 0)
db | | | INSERT INTO workout_logs (user_id, workout_name, logged_at) VALUES ({kat}, 'x', date_trunc('minute', now()) - interval '10 min 1 second')
kat | nothing_logged | it is 00:10 where you are, and you trained until 23:59 | SELECT claim_daily_goal('training', LATE)
db | | | UPDATE workout_logs SET logged_at = logged_at + interval '1 second' WHERE user_id = {kat}
kat | 100 | from 00:00 it counts | SELECT claim_daily_goal('training', LATE)
save kit
kit | INFO | one workout, asked as if in UTC, UTC-12 and UTC+14 | SELECT claim_daily_goal('training', 0) || ' ' || claim_daily_goal('training', -720) || ' ' || claim_daily_goal('training', 840)
kit | 0 0 0 | no fourth day in a time zone that does not exist | SELECT claim_daily_goal('training', 2000000000) || ' ' || claim_daily_goal('training', -2000000000) || ' ' || claim_daily_goal('training', NULL)
# Stories
db | | | INSERT INTO friendships (requester_id, addressee_id, status) VALUES ({lou}, {liv}, 'accepted'), ({liv}, {mel}, 'pending'), ({liv}, {nat}, 'accepted'), ({ole}, {liv}, 'accepted'), ({liv}, {pip}, 'accepted'), ({liv}, {rex}, 'accepted')
db | | | INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ({nat}, {liv}), ({liv}, {ole})
save liv
liv | refused | you cannot date it ahead | INSERT INTO workout_stories (workout_log_id, created_at) SELECT id, now() + interval '1 day' FROM workout_logs
liv | 1 rows | you put your workout up | INSERT INTO workout_stories (workout_log_id) SELECT id FROM workout_logs
liv | 0 rows | putting it up twice changes nothing | INSERT INTO workout_stories (workout_log_id) SELECT id FROM workout_logs ON CONFLICT (workout_log_id) DO NOTHING
lou | 1 | a friend sees it | SELECT count(*) FROM friend_stories()
mel | 0 | somebody who has not answered your request | SELECT count(*) FROM friend_stories()
nat | 0 | a friend who blocked you | SELECT count(*) FROM friend_stories()
ole | 0 | a friend you blocked | SELECT count(*) FROM friend_stories()
lou | 0 | a friend cannot read the story table | SELECT count(*) FROM workout_stories
lou | 0 | or your workouts | SELECT count(*) FROM workout_logs
lou | 0 rows | or take your story down | DELETE FROM workout_stories WHERE user_id = {liv}
liv | refused | you cannot change when it was put up | UPDATE workout_stories SET created_at = now() + interval '1 day'
db | | | UPDATE workout_stories SET created_at = now() - interval '24 hours' + interval '1 second' WHERE user_id = {liv}
lou | 1 | a friend, one second before 24 hours | SELECT count(*) FROM friend_stories()
db | | | UPDATE workout_stories SET created_at = now() - interval '24 hours' WHERE user_id = {liv}
lou | 0 | a friend, after 24 hours | SELECT count(*) FROM friend_stories()
liv | 0 1 | you: no longer up, but the row is still yours | SELECT (SELECT count(*) FROM friend_stories()) || ' ' || (SELECT count(*) FROM workout_stories)
db | | | UPDATE workout_stories SET created_at = now() WHERE user_id = {liv}
pip | 1 1 | another friend: stories, and people beside them on the board | SELECT (SELECT count(*) FROM friend_stories()) || ' ' || (SELECT count(*) - 1 FROM weekly_board(0))
pip | | | DELETE FROM friendships WHERE requester_id = {liv}
pip | 0 0 | after ending the friendship | SELECT (SELECT count(*) FROM friend_stories()) || ' ' || (SELECT count(*) - 1 FROM weekly_board(0))
rex | 1 1 | another friend | SELECT (SELECT count(*) FROM friend_stories()) || ' ' || (SELECT count(*) - 1 FROM weekly_board(0))
liv | | | SELECT block_user({rex})
rex | 0 0 | after you block them | SELECT (SELECT count(*) FROM friend_stories()) || ' ' || (SELECT count(*) - 1 FROM weekly_board(0))
liv | 2 | your own board: you and the one friend left | SELECT count(*) FROM weekly_board(0)
liv | 1 rows | you take it down | DELETE FROM workout_stories
lou | 0 | a friend, after that | SELECT count(*) FROM friend_stories()
liv | 1 rows | you put it up again | INSERT INTO workout_stories (workout_log_id) SELECT id FROM workout_logs
liv | | | DELETE FROM workout_logs
lou | 0 | a friend, after you delete the workout | SELECT count(*) FROM friend_stories()
save liv
liv | | | INSERT INTO workout_stories (workout_log_id) SELECT id FROM workout_logs
db | | | SELECT delete_user_data({liv})
db | 0 | nothing is left after you delete your account | SELECT count(*) FROM workout_stories WHERE user_id = {liv}
# The weekly board
db | | | INSERT INTO friendships (requester_id, addressee_id, status) VALUES ({sky}, {tia}, 'accepted')
db | | | INSERT INTO xp_logs (user_id, amount, source, created_at) VALUES ({sky}, 10, 'a', MONDAY(0) - interval '1 second'), ({sky}, 20, 'b', MONDAY(0)), ({sky}, 40, 'c', now())
db | | | INSERT INTO workout_logs (user_id, workout_name, duration, logged_at) VALUES ({sky}, 'Old', 100, MONDAY(0) - interval '1 second'), ({sky}, 'New', 200, MONDAY(0))
tia | 60 70 200 1 | a friend: XP this week, XP ever, seconds, workouts. Not the second before Monday | SELECT week_xp || ' ' || total_xp || ' ' || week_seconds || ' ' || week_workouts FROM weekly_board(0) WHERE id = {sky}
db | | | INSERT INTO xp_logs (user_id, amount, source, created_at) VALUES ({wim}, 1, 'a', MONDAY(-720) - interval '1 second'), ({wim}, 2, 'b', MONDAY(-720)), ({win}, 1, 'a', MONDAY(840) - interval '1 second'), ({win}, 2, 'b', MONDAY(840))
wim | 2 | from Monday where you are, in UTC-12 | SELECT week_xp FROM weekly_board(-720)
win | 2 | and in UTC+14 | SELECT week_xp FROM weekly_board(840)
wim | 2 | a time zone that does not exist counts as UTC-12 | SELECT week_xp FROM weekly_board(-2000000000)
win | 2 | or as UTC+14 | SELECT week_xp FROM weekly_board(2000000000)
sky | 60 | no time zone counts as UTC | SELECT week_xp FROM weekly_board(NULL) WHERE id = {sky}
link l1 sky tia
link l2 sky tia
link l3 sky
finish l1 sky tia
finish l2 sky
finish l3 sky
tia | 1 1 | Link Ups: one together. Not the one without a set of yours, not the one alone | SELECT string_agg(week_linkups::text, ' ') FROM weekly_board(0)
db | | | UPDATE linkup_members SET finished_at = MONDAY(0) - interval '1 second' WHERE session_id = [l1]
tia | 0 0 | nor one of last week | SELECT string_agg(week_linkups::text, ' ') FROM weekly_board(0)
tia | | | INSERT INTO workout_logs (user_id, workout_name, duration, logged_at) VALUES ({tia}, 'x', 2000000000, now() + interval '50 years')
tia | 0 0 | a workout your phone dates 50 years ahead is on no board: seconds and workouts | SELECT week_seconds || ' ' || week_workouts FROM weekly_board(0) WHERE id = {tia}
# Friend requests
uno | requested | you ask | SELECT send_friend_request({vera})
uno | 0 rows | you cannot accept it yourself | UPDATE friendships SET status = 'accepted' WHERE requester_id = {uno}
will | 0 rows | nor can somebody else | UPDATE friendships SET status = 'accepted' WHERE requester_id = {uno}
vera | refused | accepting cannot change who asked | UPDATE friendships SET status = 'accepted', requester_id = {will} WHERE addressee_id = {vera}
vera | refused | or who was asked | UPDATE friendships SET status = 'accepted', addressee_id = {will} WHERE addressee_id = {vera}
vera | refused | or when | UPDATE friendships SET status = 'accepted', created_at = now() WHERE addressee_id = {vera}
vera | refused | or its id | UPDATE friendships SET status = 'accepted', id = gen_random_uuid() WHERE addressee_id = {vera}
vera | 1 rows | the one you asked accepts | UPDATE friendships SET status = 'accepted' WHERE addressee_id = {vera}
vera | refused | and cannot make it a request again | UPDATE friendships SET status = 'pending' WHERE addressee_id = {vera}
will | refused | nobody writes a friendship themselves | INSERT INTO friendships (requester_id, addressee_id, status) VALUES ({uno}, {will}, 'accepted')
db | true | it is between the two of you | SELECT count(*) = 1 AND bool_and(status = 'accepted') FROM friendships WHERE requester_id = {uno} AND addressee_id = {vera}
# Blocking: what 004 put into the functions of 003. Running 003 again takes it away, and 010 does not bring it back
link m1 lex kay
link m2 lex
db | | | UPDATE linkup_sessions SET status = 'active' WHERE id = [m1]
db | | | UPDATE linkup_sessions SET code = 'check1' WHERE id = [m2]
db | | | UPDATE profiles SET handle = 'check_lex' WHERE id = {lex}
kay | 1 1 | somebody finds you by username, and sees your card in a Link Up with you | SELECT (SELECT count(*) FROM find_player('check_lex')) || ' ' || (SELECT count(*) FROM player_cards(ARRAY[{lex}]))
lex | | | SELECT block_user({kay})
kay | 0 0 | after you block them: neither | SELECT (SELECT count(*) FROM find_player('check_lex')) || ' ' || (SELECT count(*) FROM player_cards(ARRAY[{lex}]))
kay | ERROR P0001 invalid_target | they cannot ask to be friends | SELECT send_friend_request({lex})
kay | ERROR P0001 not_found | or join your Link Up with its code | SELECT join_linkup('check1')
noa | true | somebody else can | SELECT join_linkup('check1') IS NOT NULL
# What phones may touch
sky | 3 | you read your own XP | SELECT count(*) FROM xp_logs
tia | 0 | a friend reads none of it | SELECT count(*) FROM xp_logs
nobody | refused | signed out: XP | SELECT 1 FROM xp_logs
nobody | refused | signed out: stories | SELECT 1 FROM workout_stories
nobody | refused | signed out: what was counted | SELECT 1 FROM linkup_workouts
nobody | refused | signed out: who has a story up | SELECT 1 FROM friend_stories()
nobody | refused | signed out: the board | SELECT 1 FROM weekly_board(0)
sky | refused | nor do you see what was counted | SELECT 1 FROM linkup_workouts
sky | refused | or write your own XP | INSERT INTO xp_logs (user_id, amount, source) VALUES ({sky}, 100, 'x')
nobody | 0 | signed out: friendships | SELECT count(*) FROM friendships
nobody | refused | signed out: accepting a request | UPDATE friendships SET status = 'accepted'
db | claim_daily_goal, claim_linkup_xp | the only functions a phone may call that write XP | SELECT string_agg(proname, ', ' ORDER BY proname) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND regexp_like(prosrc, '(insert\s+into|update|delete\s+from)\s+(public\.)?xp_logs', 'i') AND has_function_privilege('authenticated', oid, 'EXECUTE')
db | 1 1 | one version of each Link Up function, no old one next to it | SELECT count(*) FILTER (WHERE proname = 'claim_linkup_xp') || ' ' || count(*) FILTER (WHERE proname = 'claim_recent_linkup_xp') FROM pg_proc WHERE pronamespace = 'public'::regnamespace
$steps$;
  people jsonb := '{}'; links jsonb := '{}'; boss text := current_user;
  line text; word text[]; step text[]; p text; q text; got text; code text; u uuid; n int;
  checks int := 0; bad int := 0; res text := '';
  mins int := extract(hour FROM now() AT TIME ZONE 'UTC') * 60 + extract(minute FROM now() AT TIME ZONE 'UTC');
  late int := CASE WHEN 10 - mins < -720 THEN 1450 - mins ELSE 10 - mins END;
  zone int := CASE WHEN mins >= 600 THEN 840 ELSE -720 END;
BEGIN
  FOREACH line IN ARRAY string_to_array(replace(steps, E'\r', ''), E'\n') LOOP
    CONTINUE WHEN line = '';
    IF line LIKE '# %' THEN res := res || E'\n' || line; CONTINUE; END IF;
    word := string_to_array(line, ' ');
    step := regexp_match(line, '^(\w+) \| (.*?) ?\| (.*?) ?\| (.*)$');

    -- Everybody in this step who is new gets an account
    FOR p IN SELECT DISTINCT x FROM (
      SELECT m[1] AS x FROM regexp_matches(line, '\{(\w+)\}', 'g') m
      UNION ALL SELECT step[1] WHERE step IS NOT NULL
      UNION ALL SELECT unnest(word[CASE word[1] WHEN 'save' THEN 2 ELSE 3 END:]) WHERE step IS NULL) all_names
      WHERE x NOT IN ('db', 'nobody') AND NOT people ? x
    LOOP
      u := gen_random_uuid();
      INSERT INTO auth.users (id, instance_id, aud, role, email)
        VALUES (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u || '@example.invalid');
      INSERT INTO profiles (id, username) VALUES (u, p);
      people := people || jsonb_build_object(p, u);
    END LOOP;

    IF step IS NULL THEN
      FOREACH p IN ARRAY word[CASE word[1] WHEN 'save' THEN 2 ELSE 3 END:] LOOP
        u := (people->>p)::uuid;
        PERFORM set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
        PERFORM set_config('role', 'authenticated', true);
        IF word[1] = 'link' AND NOT links ? word[2] THEN
          SELECT s.code, links || jsonb_build_object(word[2], s.id) INTO code, links FROM create_linkup(NULL) s;
        ELSIF word[1] = 'link' THEN
          PERFORM join_linkup(code);
        ELSIF word[1] = 'save' THEN
          INSERT INTO workout_logs (user_id, workout_name, duration, sets_detail)
            VALUES (u, 'Check', 1800, '[{"name":"Bench Press","sets":[{"type":"WS","weight":"95","reps":"8"}]}]');
        ELSIF word[1] = 'finish' THEN
          UPDATE linkup_members SET sets_done = 3, pr_count = 5, finished_at = now()
            WHERE session_id = (links->>word[2])::uuid AND user_id = u;
        ELSE RAISE EXCEPTION 'cannot read this step: %', line;
        END IF;
        PERFORM set_config('role', boss, true);
      END LOOP;
      CONTINUE;
    END IF;

    q := step[4];
    FOR p IN SELECT jsonb_object_keys(people) LOOP q := replace(q, '{' || p || '}', quote_literal(people->>p) || '::uuid'); END LOOP;
    FOR p IN SELECT jsonb_object_keys(links) LOOP q := replace(q, '[' || p || ']', quote_literal(links->>p) || '::uuid'); END LOOP;
    q := regexp_replace(q, 'LIFT\(([\d.]+)\)', '''[{"name":"Bench Press","sets":[{"type":"WS","weight":"\1","reps":"8"}]}]''::jsonb', 'g');
    q := replace(replace(q, 'ZONE)', zone || ')'), 'LATE)', late || ')');
    q := replace(q, 'UTCDAY', '(date_trunc(''day'', now() AT TIME ZONE ''UTC'') AT TIME ZONE ''UTC'')');
    q := regexp_replace(q, 'MONDAY\((-?\d+)\)', '((date_trunc(''week'', now() AT TIME ZONE ''UTC'' + make_interval(mins => \1)) - make_interval(mins => \1)) AT TIME ZONE ''UTC'')', 'g');
    IF step[1] <> 'db' THEN
      PERFORM set_config('request.jwt.claims', CASE step[1] WHEN 'nobody' THEN '{"role":"anon"}'
        ELSE json_build_object('sub', people->>step[1], 'role', 'authenticated')::text END, true);
      PERFORM set_config('role', CASE step[1] WHEN 'nobody' THEN 'anon' ELSE 'authenticated' END, true);
    END IF;
    BEGIN
      IF q ILIKE 'SELECT%' THEN EXECUTE q INTO got;
      ELSE EXECUTE q; GET DIAGNOSTICS n = ROW_COUNT; got := n || ' rows'; END IF;
    EXCEPTION
      WHEN insufficient_privilege THEN got := 'refused';
      WHEN OTHERS THEN got := CASE WHEN SQLERRM = 'nothing_logged' THEN SQLERRM ELSE 'ERROR ' || SQLSTATE || ' ' || SQLERRM END;
    END;
    PERFORM set_config('role', boss, true);

    IF step[2] IN ('', '.') THEN  -- only sets something up: it has to work
      CONTINUE WHEN got IS NULL OR got NOT LIKE 'ERROR%' AND got <> 'refused';
      step[2] := 'no error'; step[3] := left(q, 90);
    END IF;
    checks := checks + 1;
    IF step[2] NOT IN ('INFO', COALESCE(got, 'null')) THEN bad := bad + 1; END IF;
    res := res || E'\n' || CASE step[2] WHEN 'INFO' THEN 'INFO ' WHEN COALESCE(got, 'null') THEN 'ok   ' ELSE 'BAD  ' END
      || step[1] || ', ' || step[3] || ': ' || COALESCE(got, 'null')
      || CASE WHEN step[2] IN ('INFO', COALESCE(got, 'null')) THEN '' ELSE ' (wanted ' || step[2] || ')' END;
  END LOOP;
  RAISE EXCEPTION 'ROLLED BACK ON PURPOSE. % checks, % bad%', checks, bad, res;
END $check$;
