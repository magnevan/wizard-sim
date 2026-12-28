# The warband roster's per-character options, shared by roster.sh (baked renders) and export.sh (live 3D models).
# Sourced from the repo root. P is the props file.
P=tools/sprites-3d/props.py
# slug: render options (props and grafted parts on bones, size, and a clip's body turn or bow release)
declare -A OPTS=(
  [raider-hooded]="--fists=Right:0.65 --prop=$P:hooked-blade@RightHand"
  [raider-goggles]="--fists=Right:0.62 --prop=$P:knife@RightHand"
  [shaman]=""   # his staff is drawn by the game (view3d/enemy-magic.ts; shaman_staff.py; export.sh only)
  [torchbearer]=""   # his straw and torch are drawn by the game (view3d/torchbearers.ts; torch_gear.py; export.sh only)
  [archer]="--fists=Left:0.73 --prop=$P:bow@LeftHand --release=archery_shot:39 --yaw=archery_shot:-90:14:30:48:58"   # the clip shoots out of its left side
  [shieldbearer]="--fists=Right:0.68 --fists=Left:0.75 --prop=$P:spear@RightHand --prop=$P:shield@LeftForeArm"
  [hooker]="--fists=Right:0.74 --prop=$P:hook@RightHand --prop=$P:lantern@Spine02 --prop=$P:lantern-cap@Spine02 --show=hook"   # (one makes off with the tower's lantern: view3d/garden.ts)
  [chieftain]="--fists=Right:1.4 --prop=$P:maul@RightHand --canvas=96 --height=1.8"   # (the fist: props.py CHIEF_FIST)
  [wizard]="--prop=$P:staff~0.1@RightHand --firm=sword_slash --canvas=64 --height=1.28"   # 1.4x the code wizard (the user: 1.7 too big)
  [sergeant]="--prop=$P:sergeant-maul@RightHand --height=1.5"   # the guards' yard's drill sergeant (export.sh only)
  [old-soldier]="--height=1.27 --prop=$P:practice-sword@RightHand --show=none" [young-soldier]="--height=1.24 --prop=$P:practice-sword@RightHand" [sling-soldier]="--height=1.3"   # and her three soldiers
  # the start court's teacher and graduates, as tall as the wizard in his hat
  [master]="--height=1.26 --prop=$P:list-board@LeftHand" [graduate-1]="--height=1.28 --prop=$P:hilt@RightHand" [graduate-2]="--height=1.28 --prop=$P:hilt-left@LeftHand"
  # the water well's keeper, as tall as the wizard in his hat
  [well-keeper]="--height=1.24 --fists=Right:1.1 --prop=$P:wrench@RightHand"
  # the dead and the sun cult (2026-12-25, export.sh only): sizes against the wizard's 1.28 as Magne saw them
  [skeleton]="--prop=$P:pitchfork@RightHand --height=1.11" [cultist]="--prop=$P:sickle@RightHand --height=1.14"
  [cult-bruiser]="--prop=$P:club@RightHand --height=1.32" [cult-priest]="--height=1.34"
  [necromancer]="--prop=$P:shovel@RightHand --prop=$P:grave-lantern@LeftHand --height=1.82" [dead-knight]="--prop=$P:chipped-sword@RightHand --height=1.82"
  # the infirmary's people, about the wizard's height (export.sh only: no baked sheets)
  [nurse]="--height=1.2" [guard]="--height=1.3 --fists=Right:1.2 --prop=$P:shortsword@RightHand" [groundskeeper]="--height=1.2" 
  [farmwife]="--height=1.17" [farmhand]="--height=1.2" [oldwoman]="--height=1.05"   # the country people (export.sh only)
  [smith]="--height=1.32" [reeve]="--height=1.29" [innkeeper]="--height=1.13" [miller]="--height=1.07" [shepherd]="--height=1.07" [child]="--height=0.8"   # and those who have a trade in a village
  # the four who wait by the shadow town's last lamp (export.sh only)
  [lamplighter]="--height=1.17 --fists=Left:1.2 --prop=$P:hand-lantern~0.1@LeftHand" [gravedigger]="--height=1.3 --fists=Left:1.2 --prop=$P:spade~0.1@LeftHand" [town-nurse]="--height=1.2" [mayor]="--height=1.2"
  [horse]="--height=1.6 --hips=hips --track=head"   # the travelling merchant's (export.sh only)
  # (two of them bring what they fought with to the freed well; hidden unless the game asks, view3d/patients.ts)
  [wounded]="--height=1.28 --prop=$P:soldier-bow@Spine02 --show=none" [wounded2]="--height=1.22 --prop=$P:soldier-shield@LeftForeArm --show=none"
)
# the wizard also carries every conjured weapon and guard (wizprops.py), hidden: the game shows the one the seat holds
# (--show: the props shown when the game names none; baked renders take only the staff)
W=tools/sprites-3d/wizprops.py
WIZ_ARMS="--show=staff"
for a in sword earthmaul focus frostspear whip trident; do WIZ_ARMS="$WIZ_ARMS --prop=$W:$a~0.25@RightHand"; done
# the bow is held in the left hand and drawn with the right, as the archer's; its clip turns the body sideways, as the archer's
WIZ_ARMS="$WIZ_ARMS --prop=$W:icebow~0.25@LeftHand --release=archery_shot:39 --yaw=archery_shot:-90:24:31:48:58"
# guards are soft too (round 3): kept upright, picture-up toward the sky, whatever the forearm does (wizprops.py PROP_AXIS)
for a in mirror bulwark ember rime spark tide prism leaf spike; do WIZ_ARMS="$WIZ_ARMS --prop=$W:$a~0.15@LeftForeArm"; done
# slug: its folder under tools/sprites-3d/output when it isn't the slug
declare -A DIR=([raider-hooded]=meshy-rig)
ROSTER=(raider-hooded raider-goggles archer shieldbearer hooker chieftain wizard)
