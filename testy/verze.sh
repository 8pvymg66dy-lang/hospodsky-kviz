#!/bin/sh
# Přepíše číslo verze v odkazech na skripty a styly, aby prohlížeč nemíchal starou a novou verzi.
# Použití: sh testy/verze.sh 2.2
sed -i.zal -E "s#(from '\.{1,2}/[a-z]+\.js)(\?v=[0-9.]+)?'#\1?v=$1'#" js/*.js
sed -i.zal -E "s#(js/[a-z]+\.js|css/styl\.css)(\?v=[0-9.]+)?\"#\1?v=$1\"#" *.html
rm -f js/*.zal ./*.zal
