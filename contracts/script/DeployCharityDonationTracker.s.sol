
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {CharityDonationTracker} from "../src/CharityDonationTracker.sol";

contract DeployCharityDonationTracker is Script {
    function run() external returns (CharityDonationTracker) {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");

        // The existing Sepolia contract will be used for
        // authenticated migration of its remaining funds.
        address legacyContractAddress =
            vm.envAddress("LEGACY_CONTRACT_ADDRESS");

        vm.startBroadcast(deployerPrivateKey);

        CharityDonationTracker tracker =
            new CharityDonationTracker(legacyContractAddress);

        vm.stopBroadcast();

        console2.log(
            "New CharityDonationTracker deployed at:",
            address(tracker)
        );

        console2.log(
            "Legacy CharityDonationTracker:",
            legacyContractAddress
        );

        return tracker;
    }
}
