import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLiquipediaBio,birthInput} from '../js/career-person-bio.mjs';

const pasted=`Name:
Denis Otawio Cardoso Castelo
Nationality:
[Brazil](https://liquipedia.net/freefire/Category:Brazil) [Brazil](https://liquipedia.net/freefire/Category:Brazil)
Born:
July 1, 2003 (age 23)
Status:
[Retired](https://liquipedia.net/freefire/Retired)
Alternate IDs:
Geerty2k

Approx. Total Winnings:
$8,165`;
test('the Liquipedia box gives only the name and the birth date',()=>{
 assert.deepEqual(parseLiquipediaBio(pasted),{name:'Denis Otawio Cardoso Castelo',birth:'01/07/2003'});
 assert.deepEqual(parseLiquipediaBio('Name: José da Silva\r\nBorn: 9 March 2001 (age 25)'),{name:'José da Silva',birth:'09/03/2001'});
 assert.deepEqual(parseLiquipediaBio('|id=Nick\n|name=Ana Souza\n|birth_date=2004-02-29'),{name:'Ana Souza',birth:'29/02/2004'});
});
test('missing or incomplete data stays empty instead of being guessed',()=>{
 assert.deepEqual(parseLiquipediaBio('Name:\nNationality:\nBrazil\nBorn:\n2003 (age 22-23)'),{name:'',birth:''});
 assert.deepEqual(parseLiquipediaBio('Alternate IDs:\nGeerty2k\nBorn: February 30, 2003'),{name:'',birth:''});
});
test('the saved birth returns to the form in the format the person types',()=>{
 assert.equal(birthInput({date:'2003-07-01'}),'01/07/2003');assert.equal(birthInput({age:23}),'23');assert.equal(birthInput(null),'');
});
