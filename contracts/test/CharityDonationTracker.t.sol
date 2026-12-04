// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {CharityDonationTracker} from "../src/CharityDonationTracker.sol";

// =============================================================
// TEST HELPERS
// =============================================================

contract RejectEther {
    receive() external payable {
        revert("Payment rejected");
    }
}

contract LegacyFundsSource {
    receive() external payable {}

    function sendTo(
        address payable destination,
        uint256 amount
    ) external {
        (bool success, ) = destination.call{value: amount}("");

        require(success, "Migration failed");
    }
}

contract ReentrantAdministrator {
    CharityDonationTracker public immutable tracker;

    bool public reentryBlocked;

    constructor(CharityDonationTracker _tracker) {
        tracker = _tracker;
    }

    function attack(uint256 amount) external {
        tracker.transferGeneralFunds(
            payable(address(this)),
            amount,
            "Legitimate transfer"
        );
    }

    receive() external payable {
        (bool success, ) = address(tracker).call(
            abi.encodeWithSelector(
                CharityDonationTracker.transferGeneralFunds.selector,
                payable(address(this)),
                1 ether,
                "Reentrant attempt"
            )
        );

        reentryBlocked = !success;
    }
}

// =============================================================
// MAIN TEST SUITE
// =============================================================

contract CharityDonationTrackerTest is Test {

    CharityDonationTracker tracker;

    address admin1;
    address admin2 = makeAddr("admin2");
    address admin3 = makeAddr("admin3");
    address admin4 = makeAddr("admin4");
    address admin5 = makeAddr("admin5");

    address donor = makeAddr("donor");
    address anotherDonor = makeAddr("anotherDonor");
    address recipient = makeAddr("recipient");

    uint8 constant GENERAL = 0;
    uint8 constant WATER = 1;
    uint8 constant EDUCATION = 2;
    uint8 constant MEDICAL = 3;
    uint8 constant REFORESTATION = 4;

    // Event declarations used for event assertions.

    event CharityDonationReceived(
        address indexed donor,
        address indexed destination,
        uint8 indexed causeId,
        uint256 amount,
        string narration,
        uint256 timestamp
    );

    event CharityFundsTransferred(
        address indexed administrator,
        address indexed recipient,
        uint8 indexed fundCategory,
        uint256 amount,
        string narration,
        uint256 timestamp
    );

    event CharityAllFundsTransferred(
        address indexed administrator,
        address indexed recipient,
        uint256 totalAmount,
        uint256[5] allocations,
        string narration,
        uint256 timestamp
    );

    event AdministratorAdded(
        address indexed newAdministrator,
        address indexed addedBy,
        uint256 timestamp
    );

    event AdministratorRemoved(
        address indexed removedAdministrator,
        address indexed removedBy,
        uint256 timestamp
    );

    event PrimaryAdministratorTransferred(
        address indexed previousPrimaryAdministrator,
        address indexed newPrimaryAdministrator,
        uint256 timestamp
    );

    event LegacyFundsMigrated(
        address indexed previousContract,
        address indexed destination,
        uint256 amount,
        uint256 timestamp
    );

    event UnallocatedFundsAssignedToGeneral(
        uint256 amount,
        uint256 timestamp
    );

    // =============================================================
    // SETUP
    // =============================================================

    function setUp() public {
        tracker = new CharityDonationTracker(address(0));

        admin1 = address(this);

        vm.deal(address(this), 100 ether);
        vm.deal(donor, 100 ether);
        vm.deal(anotherDonor, 100 ether);
        vm.deal(recipient, 100 ether);
        vm.deal(admin2, 100 ether);
        vm.deal(admin3, 100 ether);
        vm.deal(admin4, 100 ether);
    }

    receive() external payable {}

    function _longNarration()
        internal
        pure
        returns (string memory)
    {
        bytes memory narration = new bytes(281);

        for (uint256 i = 0; i < narration.length; i++) {
            narration[i] = 0x61;
        }

        return string(narration);
    }

    function _donate(
        uint8 causeId,
        uint256 amount,
        string memory narration
    ) internal {
        vm.prank(donor);

        tracker.donateToCharity{value: amount}(
            causeId,
            narration
        );
    }

    function _directDonate(uint256 amount) internal {
        vm.prank(donor);

        (bool success, ) =
            address(tracker).call{value: amount}("");

        assertTrue(success);
    }

    // =============================================================
    // CONSTRUCTOR AND ADMINISTRATOR INITIALIZATION
    // =============================================================

    function testPrimaryAdministratorIsDeployer() public view {
        assertEq(tracker.primaryAdministrator(), admin1);
        assertTrue(tracker.isAdministrator(admin1));
        assertEq(tracker.administratorCount(), 1);
        assertEq(tracker.MAX_ADMINISTRATORS(), 4);
    }

    function testConstructorStoresLegacyContract() public {
        LegacyFundsSource legacy = new LegacyFundsSource();

        CharityDonationTracker newTracker =
            new CharityDonationTracker(address(legacy));

        assertEq(
            newTracker.legacyContract(),
            address(legacy)
        );
    }

    function testConstructorRejectsDeployerAsLegacyContract() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidRecipient.selector
        );

        new CharityDonationTracker(address(this));
    }

    function testGetAdministratorsInitiallyContainsDeployer()
        public
        view
    {
        address[] memory list = tracker.getAdministrators();

        assertEq(list.length, 1);
        assertEq(list[0], admin1);
    }

    // =============================================================
    // DONATIONS BY CAUSE
    // =============================================================

    function testCleanWaterDonation() public {
        _donate(WATER, 2 ether, "Clean water project funding");

        assertEq(tracker.donationsByCause(WATER), 2 ether);
        assertEq(tracker.causeBalances(WATER), 2 ether);
        assertEq(address(tracker).balance, 2 ether);
    }

    function testEducationDonation() public {
        _donate(EDUCATION, 3 ether, "Educational materials");

        assertEq(tracker.causeBalances(EDUCATION), 3 ether);
        assertEq(tracker.donationsByCause(EDUCATION), 3 ether);
    }

    function testMedicalDonation() public {
        _donate(MEDICAL, 1 ether, "Medical equipment");

        assertEq(tracker.causeBalances(MEDICAL), 1 ether);
    }

    function testReforestationDonation() public {
        _donate(
            REFORESTATION,
            4 ether,
            "Tree planting project"
        );

        assertEq(
            tracker.causeBalances(REFORESTATION),
            4 ether
        );
    }

    function testMultipleDonationsUpdateCorrectCategories() public {
        _donate(WATER, 1 ether, "Water");
        _donate(EDUCATION, 2 ether, "Education");
        _donate(MEDICAL, 3 ether, "Medical");
        _donate(REFORESTATION, 4 ether, "Reforestation");

        assertEq(address(tracker).balance, 10 ether);

        assertEq(tracker.causeBalances(WATER), 1 ether);
        assertEq(tracker.causeBalances(EDUCATION), 2 ether);
        assertEq(tracker.causeBalances(MEDICAL), 3 ether);
        assertEq(
            tracker.causeBalances(REFORESTATION),
            4 ether
        );
    }

    function testDonationEventContainsCauseAndNarration() public {
        vm.expectEmit(true, true, true, true, address(tracker));

        emit CharityDonationReceived(
            donor,
            address(tracker),
            WATER,
            1 ether,
            "Clean water support",
            block.timestamp
        );

        _donate(WATER, 1 ether, "Clean water support");
    }

    function testDonationDestinationIsCharityContract() public {
        _donate(WATER, 1 ether, "Water project");

        assertEq(tracker.donationsByCause(WATER), 1 ether);
        assertEq(address(tracker).balance, 1 ether);
    }

    function testInvalidCauseReverts() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidCause.selector
        );

        tracker.donateToCharity(5, "Invalid cause");
    }

    function testZeroDonationReverts() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidAmount.selector
        );

        tracker.donateToCharity(
            WATER,
            "Clean water support"
        );
    }

    function testEmptyDonationNarrationReverts() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidNarration.selector
        );

        _donate(WATER, 1 ether, "");
    }

    function testNarrationOver280BytesReverts() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidNarration.selector
        );

        _donate(WATER, 1 ether, _longNarration());
    }

    function testNarrationAt280BytesIsAccepted() public {
        bytes memory narration = new bytes(280);

        for (uint256 i = 0; i < narration.length; i++) {
            narration[i] = 0x61;
        }

        _donate(WATER, 1 ether, string(narration));

        assertEq(tracker.causeBalances(WATER), 1 ether);
    }

    // =============================================================
    // GENERAL AND DIRECT DONATIONS
    // =============================================================

    function testDirectDonationIsClassifiedAsGeneral() public {
        _directDonate(2 ether);

        assertEq(tracker.generalBalance(), 2 ether);
        assertEq(tracker.donationsByCause(GENERAL), 2 ether);
        assertEq(tracker.totalDonated(), 2 ether);
    }

    function testDirectDonationRecordsGeneralEvent() public {
        vm.expectEmit(true, true, true, true, address(tracker));

        emit CharityDonationReceived(
            donor,
            address(tracker),
            GENERAL,
            1 ether,
            "Direct ETH donation - General / Unspecified",
            block.timestamp
        );

        _directDonate(1 ether);
    }

    function testZeroValueDirectDonationReverts() public {
        vm.prank(donor);

        (bool success, ) = address(tracker).call("");

        assertFalse(success);
        assertEq(address(tracker).balance, 0);
    }

    function testCauseAndGeneralBalancesRemainSeparate() public {
        _donate(WATER, 2 ether, "Water");
        _directDonate(3 ether);

        assertEq(tracker.causeBalances(WATER), 2 ether);
        assertEq(tracker.generalBalance(), 3 ether);
        assertEq(address(tracker).balance, 5 ether);
    }

    function testDonationTotalsAreCorrect() public {
        _donate(WATER, 2 ether, "Water");
        _donate(EDUCATION, 3 ether, "Education");
        _directDonate(1 ether);

        assertEq(tracker.totalDonated(), 6 ether);
        assertEq(tracker.totalFundsReceived(), 6 ether);
    }

    // =============================================================
    // BALANCE AND ACCOUNTING
    // =============================================================

    function testAdministratorCanCheckCharityBalance() public {
        _donate(WATER, 2 ether, "Water");

        assertEq(tracker.getCharityBalance(), 2 ether);
    }

    function testUnauthorizedWalletCannotCheckRestrictedBalance()
        public
    {
        _donate(WATER, 2 ether, "Water");

        vm.expectRevert(
            CharityDonationTracker.UnauthorizedPersonnel.selector
        );

        vm.prank(donor);
        tracker.getCharityBalance();
    }

    function testCauseBalanceGetter() public {
        _donate(MEDICAL, 3 ether, "Medical");

        assertEq(tracker.getFundBalance(MEDICAL), 3 ether);
    }

    function testGeneralBalanceGetter() public {
        _directDonate(2 ether);

        assertEq(tracker.getFundBalance(GENERAL), 2 ether);
    }

    function testAllFundBalancesAreReturnedCorrectly() public {
        _directDonate(5 ether);
        _donate(WATER, 1 ether, "Water");
        _donate(EDUCATION, 2 ether, "Education");
        _donate(MEDICAL, 3 ether, "Medical");
        _donate(REFORESTATION, 4 ether, "Reforestation");

        uint256[5] memory balances =
            tracker.getAllFundBalances();

        assertEq(balances[0], 5 ether);
        assertEq(balances[1], 1 ether);
        assertEq(balances[2], 2 ether);
        assertEq(balances[3], 3 ether);
        assertEq(balances[4], 4 ether);
    }

    function testInvalidFundCategoryReverts() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidFundCategory.selector
        );

        tracker.getFundBalance(5);
    }

    function testUnallocatedBalanceCanBeAssignedToGeneral() public {
        vm.deal(address(tracker), 2 ether);

        assertEq(tracker.getFundBalance(GENERAL), 2 ether);

        vm.expectEmit(false, false, false, true, address(tracker));

        emit UnallocatedFundsAssignedToGeneral(
            2 ether,
            block.timestamp
        );

        assertEq(tracker.syncUnallocatedFunds(), 2 ether);

        assertEq(tracker.generalBalance(), 2 ether);
        assertEq(tracker.getFundBalance(GENERAL), 2 ether);
    }

    // =============================================================
    // ADMINISTRATOR MANAGEMENT
    // =============================================================

    function testAdministratorCanAddUpToFourTotal() public {
        tracker.addAdministrator(admin2);
        tracker.addAdministrator(admin3);
        tracker.addAdministrator(admin4);

        assertTrue(tracker.isAdministrator(admin1));
        assertTrue(tracker.isAdministrator(admin2));
        assertTrue(tracker.isAdministrator(admin3));
        assertTrue(tracker.isAdministrator(admin4));

        assertEq(tracker.administratorCount(), 4);
    }

    function testFifthAdministratorCannotBeAdded() public {
        tracker.addAdministrator(admin2);
        tracker.addAdministrator(admin3);
        tracker.addAdministrator(admin4);

        vm.expectRevert(
            CharityDonationTracker.MaximumAdministratorsReached.selector
        );

        tracker.addAdministrator(admin5);
    }

    function testAnyAdministratorCanAddAnotherAdministrator() public {
        tracker.addAdministrator(admin2);

        vm.prank(admin2);
        tracker.addAdministrator(admin3);

        assertTrue(tracker.isAdministrator(admin3));
        assertEq(tracker.administratorCount(), 3);
    }

    function testUnauthorizedWalletCannotAddAdministrator() public {
        vm.expectRevert(
            CharityDonationTracker.UnauthorizedPersonnel.selector
        );

        vm.prank(donor);
        tracker.addAdministrator(admin2);
    }

    function testCannotAddZeroAddress() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidRecipient.selector
        );

        tracker.addAdministrator(address(0));
    }

    function testCannotAddDuplicateAdministrator() public {
        tracker.addAdministrator(admin2);

        vm.expectRevert(
            CharityDonationTracker.AdministratorAlreadyExists.selector
        );

        tracker.addAdministrator(admin2);
    }

    function testCannotAddContractAsAdministrator() public {
        vm.expectRevert(
            CharityDonationTracker.InvalidRecipient.selector
        );

        tracker.addAdministrator(address(tracker));
    }

    function testAdministratorListIsUpdated() public {
        tracker.addAdministrator(admin2);
        tracker.addAdministrator(admin3);

        address[] memory list = tracker.getAdministrators();

        assertEq(list.length, 3);
    }

    function testPrimaryAdministratorCanRemoveAnotherAdministrator()
        public
    {
        tracker.addAdministrator(admin2);

        tracker.removeAdministrator(admin2);

        assertFalse(tracker.isAdministrator(admin2));
        assertEq(tracker.administratorCount(), 1);
    }

    function testNonPrimaryAdministratorCannotRemoveOthers() public {
        tracker.addAdministrator(admin2);
        tracker.addAdministrator(admin3);

        vm.expectRevert(
            CharityDonationTracker.OnlyPrimaryAdministratorCanRemove.selector
        );

        vm.prank(admin2);
        tracker.removeAdministrator(admin3);
    }

    function testUnauthorizedWalletCannotRemoveAdministrator() public {
        tracker.addAdministrator(admin2);

        vm.expectRevert(
            CharityDonationTracker.UnauthorizedPersonnel.selector
        );

        vm.prank(donor);
        tracker.removeAdministrator(admin2);
    }

    function testPrimaryAdministratorCannotRemoveThemselves() public {
        vm.expectRevert(
            CharityDonationTracker.CannotRemovePrimaryAdministrator.selector
        );

        tracker.removeAdministrator(admin1);
    }

    function testCannotRemoveAdministratorThatDoesNotExist() public {
        vm.expectRevert(
            CharityDonationTracker.AdministratorDoesNotExist.selector
        );

        tracker.removeAdministrator(admin2);
    }

    function testAdministratorCountUpdatesAfterRemoval() public {
        tracker.addAdministrator(admin2);
        tracker.addAdministrator(admin3);

        tracker.removeAdministrator(admin2);

        assertEq(tracker.administratorCount(), 2);

        tracker.addAdministrator(admin4);

        assertEq(tracker.administratorCount(), 3);
    }

    function testAdministratorArrayUpdatesAfterRemoval() public {
        tracker.addAdministrator(admin2);
        tracker.addAdministrator(admin3);

        tracker.removeAdministrator(admin2);

        address[] memory list = tracker.getAdministrators();

        assertEq(list.length, 2);

        assertTrue(
            list[0] == admin1 || list[1] == admin1
        );

        assertTrue(
            list[0] == admin3 || list[1] == admin3
        );
    }

    function testRemovedAdministratorLosesPermissions() public {
        tracker.addAdministrator(admin2);
        tracker.removeAdministrator(admin2);

        vm.expectRevert(
            CharityDonationTracker.UnauthorizedPersonnel.selector
        );

        vm.prank(admin2);
        tracker.addAdministrator(admin3);
    }

    function testAdministratorAddedEventIsEmitted() public {
        vm.expectEmit(true, true, false, true, address(tracker));

        emit AdministratorAdded(
            admin2,
            admin1,
            block.timestamp
        );

        tracker.addAdministrator(admin2);
    }

    function testAdministratorRemovedEventIsEmitted() public {
        tracker.addAdministrator(admin2);

        vm.expectEmit(true, true, false, true, address(tracker));

        emit AdministratorRemoved(
            admin2,
            admin1,
            block.timestamp
        );

        tracker.removeAdministrator(admin2);
    }

    // =============================================================
    // PRIMARY ADMINISTRATOR TRANSFER
    // =============================================================

    function testPrimaryAdministratorCanTransferPrimaryRole() public {
        tracker.addAdministrator(admin2);

        tracker.transferPrimaryAdministrator(admin2);

        assertEq(tracker.primaryAdministrator(), admin2);

        // Previous primary remains a registered administrator.
        assertTrue(tracker.isAdministrator(admin1));
        assertTrue(tracker.isAdministrator(admin2));
    }

    function testPreviousPrimaryCanStillPerformAdminOperations() public {
        tracker.addAdministrator(admin2);

        tracker.transferPrimaryAdministrator(admin2);

        // The previous primary is still an administrator.
        tracker.addAdministrator(admin3);

        assertTrue(tracker.isAdministrator(admin3));
    }

    function testNonPrimaryCannotTransferPrimaryRole() public {
        tracker.addAdministrator(admin2);

        vm.expectRevert(
            CharityDonationTracker.OnlyPrimaryAdministratorCanTransfer.selector
        );

        vm.prank(admin2);
        tracker.transferPrimaryAdministrator(admin2);
    }

    function testPrimaryCannotTransferRoleToUnregisteredWallet() public {
        vm.expectRevert(
            CharityDonationTracker.NewPrimaryMustBeAdministrator.selector
        );

        tracker.transferPrimaryAdministrator(admin2);
    }

    function testPrimaryCannotTransferRoleToItself() public {
        vm.expectRevert(
            CharityDonationTracker.PrimaryAdministratorUnchanged.selector
        );

        tracker.transferPrimaryAdministrator(admin1);
    }

    function testPrimaryTransferEventIsEmitted() public {
        tracker.addAdministrator(admin2);

        vm.expectEmit(true, true, false, true, address(tracker));

        emit PrimaryAdministratorTransferred(
            admin1,
            admin2,
            block.timestamp
        );

        tracker.transferPrimaryAdministrator(admin2);
    }

    // =============================================================
    // CAUSE-SPECIFIC TRANSFERS
    // =============================================================

    function testTransferFromCauseToOtherWallet() public {
        _donate(WATER, 3 ether, "Water funding");

        uint256 recipientBefore = recipient.balance;

        tracker.transferCauseFunds(
            WATER,
            payable(recipient),
            1 ether,
            "Clean water equipment"
        );

        assertEq(recipient.balance, recipientBefore + 1 ether);
        assertEq(tracker.causeBalances(WATER), 2 ether);
        assertEq(address(tracker).balance, 2 ether);
    }

    function testCauseTransferUpdatesAccounting() public {
        _donate(WATER, 3 ether, "Water funding");

        tracker.transferCauseFunds(
            WATER,
            payable(recipient),
            1 ether,
            "Water project"
        );

        assertEq(tracker.transfersByFund(WATER), 1 ether);

        assertEq(tracker.totalTransferred(), 1 ether);
        assertEq(tracker.totalOutgoingFunds(), 1 ether);
    }

    function testCauseTransferCannotUseAnotherCauseBalance() public {
        _donate(EDUCATION, 2 ether, "Education");

        vm.expectRevert(
            abi.encodeWithSelector(
                CharityDonationTracker.InsufficientFunds.selector,
                0,
                1 ether
            )
        );

        tracker.transferCauseFunds(
            WATER,
            payable(recipient),
            1 ether,
            "Water project"
        );
    }

    function testGeneralDonationCannotBeTransferredAsACause() public {
        _directDonate(2 ether);

        vm.expectRevert(
            abi.encodeWithSelector(
                CharityDonationTracker.InsufficientFunds.selector,
                0,
                1 ether
            )
        );

        tracker.transferCauseFunds(
            WATER,
            payable(recipient),
            1 ether,
            "Water project"
        );
    }

    function testGeneralCauseIdCannotUseCauseTransfer() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidCause.selector
        );

        tracker.transferCauseFunds(
            GENERAL,
            payable(recipient),
            1 ether,
            "General purpose"
        );
    }

    function testAnyAdministratorCanTransferCauseFunds() public {
        tracker.addAdministrator(admin2);

        _donate(WATER, 2 ether, "Water");

        vm.prank(admin2);

        tracker.transferCauseFunds(
            WATER,
            payable(admin2),
            1 ether,
            "Water equipment"
        );

        assertEq(tracker.causeBalances(WATER), 1 ether);
        assertEq(tracker.transfersByFund(WATER), 1 ether);
        assertEq(tracker.totalTransferred(), 1 ether);
        assertEq(tracker.totalOutgoingFunds(), 1 ether);
    }

    // =============================================================
    // GENERAL FUND TRANSFERS
    // =============================================================

    function testTransferGeneralFunds() public {
        _directDonate(3 ether);

        uint256 recipientBefore = recipient.balance;

        tracker.transferGeneralFunds(
            payable(recipient),
            1 ether,
            "General charity expenditure"
        );

        assertEq(recipient.balance, recipientBefore + 1 ether);
        assertEq(tracker.generalBalance(), 2 ether);
    }

    function testGeneralTransferUpdatesAccounting() public {
        _directDonate(3 ether);

        tracker.transferGeneralFunds(
            payable(recipient),
            1 ether,
            "General expenditure"
        );

        assertEq(tracker.transfersByFund(GENERAL), 1 ether);
        assertEq(tracker.totalOutgoingFunds(), 1 ether);
    }

    function testGeneralTransferCannotSpendCauseAllocation() public {
        _donate(WATER, 2 ether, "Water project");

        vm.expectRevert(
            abi.encodeWithSelector(
                CharityDonationTracker.InsufficientFunds.selector,
                0,
                1 ether
            )
        );

        tracker.transferGeneralFunds(
            payable(recipient),
            1 ether,
            "General project"
        );
    }

    function testAnyAdministratorCanTransferGeneralFunds() public {
        tracker.addAdministrator(admin2);

        _directDonate(2 ether);

        vm.prank(admin2);

        tracker.transferGeneralFunds(
            payable(admin2),
            1 ether,
            "General expenditure"
        );

        assertEq(tracker.generalBalance(), 1 ether);
    }

    // =============================================================
    // TRANSFER VALIDATION
    // =============================================================

    function testTransferRequiresNarration() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidNarration.selector
        );

        tracker.transferGeneralFunds(
            payable(recipient),
            1 ether,
            ""
        );
    }

    function testTransferNarrationCannotExceed280Bytes() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidNarration.selector
        );

        tracker.transferGeneralFunds(
            payable(recipient),
            1 ether,
            _longNarration()
        );
    }

    function testTransferAmountMustBePositive() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidAmount.selector
        );

        tracker.transferGeneralFunds(
            payable(recipient),
            0,
            "General expenditure"
        );
    }

    function testTransferCannotExceedCategoryBalance() public {
        _directDonate(1 ether);

        vm.expectRevert(
            abi.encodeWithSelector(
                CharityDonationTracker.InsufficientFunds.selector,
                1 ether,
                2 ether
            )
        );

        tracker.transferGeneralFunds(
            payable(recipient),
            2 ether,
            "General expenditure"
        );
    }

    function testTransferCannotUseZeroAddressRecipient() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidRecipient.selector
        );

        tracker.transferGeneralFunds(
            payable(address(0)),
            1 ether,
            "General expenditure"
        );
    }

    function testTransferCannotSendToContractItself() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidRecipient.selector
        );

        tracker.transferGeneralFunds(
            payable(address(tracker)),
            1 ether,
            "General expenditure"
        );
    }

    function testUnauthorizedWalletCannotTransferCauseFunds() public {
        _donate(WATER, 2 ether, "Water");

        vm.expectRevert(
            CharityDonationTracker.UnauthorizedPersonnel.selector
        );

        vm.prank(donor);

        tracker.transferCauseFunds(
            WATER,
            payable(recipient),
            1 ether,
            "Water project"
        );
    }

    function testUnauthorizedWalletCannotTransferGeneralFunds() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.UnauthorizedPersonnel.selector
        );

        vm.prank(donor);

        tracker.transferGeneralFunds(
            payable(recipient),
            1 ether,
            "General project"
        );
    }

    // =============================================================
    // FULL BALANCE TRANSFERS
    // =============================================================

    function testTransferAllFundsClearsEveryAllocation() public {
        _directDonate(5 ether);

        _donate(WATER, 1 ether, "Water");
        _donate(EDUCATION, 2 ether, "Education");
        _donate(MEDICAL, 3 ether, "Medical");
        _donate(REFORESTATION, 4 ether, "Reforestation");

        tracker.transferAllFunds(
            payable(recipient),
            "Full charity fund transfer"
        );

        assertEq(address(tracker).balance, 0);
        assertEq(tracker.generalBalance(), 0);

        assertEq(tracker.causeBalances(WATER), 0);
        assertEq(tracker.causeBalances(EDUCATION), 0);
        assertEq(tracker.causeBalances(MEDICAL), 0);
        assertEq(tracker.causeBalances(REFORESTATION), 0);
    }

    function testTransferAllFundsRecordsEveryAllocation() public {
        _directDonate(5 ether);

        _donate(WATER, 1 ether, "Water");
        _donate(EDUCATION, 2 ether, "Education");
        _donate(MEDICAL, 3 ether, "Medical");
        _donate(REFORESTATION, 4 ether, "Reforestation");

        tracker.transferAllFunds(
            payable(recipient),
            "Complete project funding"
        );

        assertEq(tracker.transfersByFund(GENERAL), 5 ether);
        assertEq(tracker.transfersByFund(WATER), 1 ether);
        assertEq(tracker.transfersByFund(EDUCATION), 2 ether);
        assertEq(tracker.transfersByFund(MEDICAL), 3 ether);
        assertEq(
            tracker.transfersByFund(REFORESTATION),
            4 ether
        );

        assertEq(tracker.totalOutgoingFunds(), 15 ether);
        assertEq(tracker.totalTransferred(), 15 ether);
    }

    function testAnyAdministratorCanTransferAllFunds() public {
        tracker.addAdministrator(admin2);

        _directDonate(2 ether);
        _donate(WATER, 1 ether, "Water");

        vm.prank(admin2);

        tracker.transferAllFunds(
            payable(recipient),
            "Full charity transfer"
        );

        assertEq(address(tracker).balance, 0);
        assertEq(tracker.administratorCount(), 2);
    }

    function testFullTransferCanGoToPrimaryAdministrator() public {
        _directDonate(2 ether);
        _donate(WATER, 1 ether, "Water");

        tracker.transferAllFunds(
            payable(admin1),
            "Full transfer to primary administrator"
        );

        assertEq(address(tracker).balance, 0);
        assertEq(tracker.causeBalances(WATER), 0);
        assertEq(tracker.generalBalance(), 0);
    }

    function testTransferAllFailsWhenBalanceIsZero() public {
        vm.expectRevert(
            CharityDonationTracker.NothingToTransfer.selector
        );

        tracker.transferAllFunds(
            payable(recipient),
            "Full transfer"
        );
    }

    function testTransferAllRejectsEmptyNarration() public {
        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.InvalidNarration.selector
        );

        tracker.transferAllFunds(
            payable(recipient),
            ""
        );
    }

    function testTransferAllEventContainsAllocationBreakdown() public {
        _directDonate(5 ether);

        _donate(WATER, 1 ether, "Water");
        _donate(EDUCATION, 2 ether, "Education");
        _donate(MEDICAL, 3 ether, "Medical");
        _donate(REFORESTATION, 4 ether, "Reforestation");

        uint256[5] memory expectedAllocations = [
            uint256(5 ether),
            uint256(1 ether),
            uint256(2 ether),
            uint256(3 ether),
            uint256(4 ether)
        ];

        vm.expectEmit(true, true, false, true, address(tracker));

        emit CharityAllFundsTransferred(
            admin1,
            recipient,
            15 ether,
            expectedAllocations,
            "Full charity transfer",
            block.timestamp
        );

        tracker.transferAllFunds(
            payable(recipient),
            "Full charity transfer"
        );
    }

    // =============================================================
    // TRANSFER EVENTS AND FAILED PAYMENTS
    // =============================================================

    function testOwnWalletTransferEmitsTransferEvent() public {
        _directDonate(2 ether);

        vm.expectEmit(true, true, true, true, address(tracker));

        emit CharityFundsTransferred(
            admin1,
            admin1,
            GENERAL,
            1 ether,
            "General expenditure",
            block.timestamp
        );

        tracker.transferGeneralFunds(
            payable(admin1),
            1 ether,
            "General expenditure"
        );
    }

    function testExternalRecipientEmitsTransferEvent() public {
        _donate(WATER, 2 ether, "Water project");

        vm.expectEmit(true, true, true, true, address(tracker));

        emit CharityFundsTransferred(
            admin1,
            recipient,
            WATER,
            1 ether,
            "Clean water equipment",
            block.timestamp
        );

        tracker.transferCauseFunds(
            WATER,
            payable(recipient),
            1 ether,
            "Clean water equipment"
        );
    }

    function testRejectedPaymentRollsBackAccounting() public {
        RejectEther rejector = new RejectEther();

        _directDonate(2 ether);

        vm.expectRevert(
            CharityDonationTracker.TransferFailed.selector
        );

        tracker.transferGeneralFunds(
            payable(address(rejector)),
            1 ether,
            "General expenditure"
        );

        assertEq(tracker.generalBalance(), 2 ether);
        assertEq(tracker.transfersByFund(GENERAL), 0);
        assertEq(tracker.totalTransferred(), 0);
        assertEq(tracker.totalOutgoingFunds(), 0);
        assertEq(address(tracker).balance, 2 ether);
    }

    function testFullTransferFailureRestoresAllAllocations() public {
        RejectEther rejector = new RejectEther();

        _directDonate(2 ether);
        _donate(WATER, 1 ether, "Water");

        vm.expectRevert(
            CharityDonationTracker.TransferFailed.selector
        );

        tracker.transferAllFunds(
            payable(address(rejector)),
            "Full transfer"
        );

        assertEq(tracker.generalBalance(), 2 ether);
        assertEq(tracker.causeBalances(WATER), 1 ether);
        assertEq(address(tracker).balance, 3 ether);
    }

    // =============================================================
    // REENTRANCY PROTECTION
    // =============================================================

    function testReentrancyAttackIsPrevented() public {
        ReentrantAdministrator attacker =
            new ReentrantAdministrator(tracker);

        tracker.addAdministrator(address(attacker));

        _directDonate(2 ether);

        attacker.attack(1 ether);

        assertTrue(attacker.reentryBlocked());

        assertEq(address(attacker).balance, 1 ether);
        assertEq(address(tracker).balance, 1 ether);
    }

    // =============================================================
    // LEGACY CONTRACT FUND MIGRATION
    // =============================================================

    function testLegacyContractCanMigrateFunds() public {
        LegacyFundsSource legacy = new LegacyFundsSource();

        CharityDonationTracker migratedTracker =
            new CharityDonationTracker(address(legacy));

        vm.deal(address(legacy), 2 ether);

        vm.expectEmit(true, true, false, true, address(migratedTracker));

        emit LegacyFundsMigrated(
            address(legacy),
            address(migratedTracker),
            2 ether,
            block.timestamp
        );

        legacy.sendTo(
            payable(address(migratedTracker)),
            2 ether
        );

        assertEq(
            migratedTracker.legacyMigratedAmount(),
            2 ether
        );

        assertEq(
            migratedTracker.generalBalance(),
            2 ether
        );

        assertEq(
            migratedTracker.totalDonated(),
            0
        );

        assertEq(
            migratedTracker.totalFundsReceived(),
            2 ether
        );

        assertEq(
            address(migratedTracker).balance,
            2 ether
        );
    }

    function testOtherDirectWalletsAreNotTreatedAsLegacy() public {
        LegacyFundsSource legacy = new LegacyFundsSource();

        CharityDonationTracker migratedTracker =
            new CharityDonationTracker(address(legacy));

        vm.deal(donor, 2 ether);

        vm.prank(donor);

        (bool success, ) =
            address(migratedTracker).call{value: 1 ether}("");

        assertTrue(success);

        assertEq(migratedTracker.legacyMigratedAmount(), 0);
        assertEq(migratedTracker.totalDonated(), 1 ether);
        assertEq(migratedTracker.generalBalance(), 1 ether);
    }
}