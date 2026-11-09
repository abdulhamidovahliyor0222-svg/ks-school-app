#!/bin/bash
# full audit matrix: real-shaped data, 360/390/430, dark+light. usage: ./shootaudit.sh outdir
O=${1:-audit}; cd "$(dirname "$0")"
for w in 360 390 430; do for th in dark light; do
 s="$O/$w-$th"
 for v in home timetable perf updates more; do ./shoot.sh $s-$v "tab=$v&theme=$th" $w; done
 ./shoot.sh $s-timetable-day "tab=timetable&seg=day&theme=$th" $w
 ./shoot.sh $s-class-sheet "tab=timetable&open=cls&theme=$th" $w
 ./shoot.sh $s-course-sheet "tab=perf&open=course&theme=$th" $w
 ./shoot.sh $s-item-sheet "tab=updates&open=item&theme=$th" $w
 ./shoot.sh $s-deadlines "tab=deadlines&theme=$th" $w
 ./shoot.sh $s-attendance "tab=attendance&theme=$th" $w
 ./shoot.sh $s-contacts "tab=contacts&theme=$th" $w
 ./shoot.sh $s-compose "tab=more&open=mail&theme=$th" $w
 ./shoot.sh $s-banners "tab=home&ps=otp&fail=1&theme=$th" $w
 ./shoot.sh $s-error "tab=home&ps=error&theme=$th" $w
 ./shoot.sh $s-ai "tab=ai&theme=$th" $w
 ./shoot.sh $s-assignments "tab=assignments&theme=$th" $w
 ./shoot.sh $s-assignment "tab=assignment&asg=1&theme=$th" $w
 ./shoot.sh $s-assignment-orig "tab=assignment&asg=1&orig=1&theme=$th" $w
 ./shoot.sh $s-submit "tab=submit&asg=1&files=1&theme=$th" $w
 ./shoot.sh $s-submit-confirm "tab=submit&asg=1&files=1&step=confirm&theme=$th" $w
 ./shoot.sh $s-submit-handoff "tab=submit&asg=1&files=1&step=handoff&theme=$th" $w
 ./shoot.sh $s-safearea "tab=home&safe=44&theme=$th" $w
done; done
