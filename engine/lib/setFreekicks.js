const {freeKick} = require('./restarts');
module.exports = {setTopFreekick: match => freeKick(match,true), setBottomFreekick: match => freeKick(match,false)};
