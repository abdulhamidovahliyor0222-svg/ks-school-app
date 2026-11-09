#!/bin/bash
cd "$(dirname "$0")"
for th in dark light; do
 for v in home timetable perf updates more; do ./shoot.sh $v-$th "tab=$v&theme=$th"; done
 ./shoot.sh timetable-day-$th "tab=timetable&theme=$th&seg=day"
 ./shoot.sh deadlines-$th "tab=deadlines&theme=$th"
 ./shoot.sh attendance-$th "tab=attendance&theme=$th"
 ./shoot.sh perf-sheet-$th "tab=perf&theme=$th&open=course"
 ./shoot.sh class-sheet-$th "tab=timetable&theme=$th&open=cls"
./shoot.sh contacts-$th "tab=contacts&theme=$th"; ./shoot.sh compose-$th "tab=more&theme=$th&open=mail"
done
./shoot.sh home-full-dark "tab=home&theme=dark" 1700
./shoot.sh perf-full-dark "tab=perf&theme=dark" 1900
./shoot.sh home-360-dark "tab=home&theme=dark" 
