// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {
    ReentrancyGuard
} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract CharityDonationTracker is ReentrancyGuard {

    // =============================================================
    // CONSTANTS
    // =============================================================

    uint256 public constant MAX_ADMINISTRATORS = 4;
    uint256 public constant MAX_NARRATION_BYTES = 280;

    // Cause ID 0 represents General / Unspecified funds.
    uint8 public constant CAUSE_UNSPECIFIED = 0;
    uint8 public constant CAUSE_CLEAN_WATER = 1;
    uint8 public constant CAUSE_RURAL_EDUCATION = 2;
    uint8 public constant CAUSE_MEDICAL_RELIEF = 3;
    uint8 public constant CAUSE_REFORESTATION = 4;

    uint8 public constant MAX_CAUSE_ID = 4;

    string private constant DIRECT_DONATION_NARRATION =
        "Direct ETH donation - General / Unspecified";

    // =============================================================
    // STATE VARIABLES
    // =============================================================

    address public primaryAdministrator;

    // Address of the previously deployed Charity Donation Tracker.
    // Pass address(0) only when no legacy contract is being migrated.
    address public immutable legacyContract;

    mapping(address => bool) private administrators;

    address[] private administratorList;

    mapping(address => uint256) private administratorIndexPlusOne;

    uint256 public administratorCount;

    // =============================================================
    // DONATION ACCOUNTING
    // =============================================================

    // Cumulative donations received for each cause.
    // Index 0 represents General / Unspecified.
    mapping(uint8 => uint256) public donationsByCause;

    // Current allocated balances.
    // Cause balances are indexed 1-4.
    mapping(uint8 => uint256) public causeBalances;

    // Current general / unallocated balance.
    uint256 public generalBalance;

    // Lifetime incoming funds.
    uint256 public totalDonated;

    uint256 public totalFundsReceived;

    // =============================================================
    // OUTGOING FUNDS ACCOUNTING
    // =============================================================

    // Total funds sent to explicitly supplied destination wallets.
    // This includes transfers to an administrator's own wallet.
    uint256 public totalTransferred;

    uint256 public totalOutgoingFunds;

    // Index 0 = General.
    // Index 1-4 = Cause-specific transfers.
    mapping(uint8 => uint256) public transfersByFund;

    // Amount received from the previous contract.
    uint256 public legacyMigratedAmount;

    // =============================================================
    // DONATION EVENTS
    // =============================================================

    event CharityDonationReceived(
        address indexed donor,
        address indexed destination,
        uint8 indexed causeId,
        uint256 amount,
        string narration,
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
    // OUTGOING TRANSFER EVENTS
    // =============================================================

    // fundCategory:
    // 0 = General
    // 1 = Clean Water
    // 2 = Rural Education
    // 3 = Medical Relief
    // 4 = Reforestation

    event CharityFundsTransferred(
        address indexed administrator,
        address indexed recipient,
        uint8 indexed fundCategory,
        uint256 amount,
        string narration,
        uint256 timestamp
    );

    // Allocation order:
    // [0] General
    // [1] Clean Water
    // [2] Rural Education
    // [3] Medical Relief
    // [4] Reforestation

    event CharityAllFundsTransferred(
        address indexed administrator,
        address indexed recipient,
        uint256 totalAmount,
        uint256[5] allocations,
        string narration,
        uint256 timestamp
    );

    // =============================================================
    // ADMINISTRATOR EVENTS
    // =============================================================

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

    // =============================================================
    // CUSTOM ERRORS
    // =============================================================

    error UnauthorizedPersonnel();

    error OnlyPrimaryAdministratorCanRemove();

    error OnlyPrimaryAdministratorCanTransfer();

    error InvalidAmount();

    error InvalidRecipient();

    error InvalidCause();

    error InvalidNarration();

    error InvalidFundCategory();

    error InsufficientFunds(
        uint256 available,
        uint256 requested
    );

    error NothingToTransfer();

    error AdministratorAlreadyExists();

    error AdministratorDoesNotExist();

    error MaximumAdministratorsReached();

    error CannotRemoveLastAdministrator();

    error CannotRemovePrimaryAdministrator();

    error NewPrimaryMustBeAdministrator();

    error PrimaryAdministratorUnchanged();

    error TransferFailed();

    error AccountingInvariantViolation();

    // =============================================================
    // CONSTRUCTOR
    // =============================================================

    constructor(address legacyContractAddress) {
        if (legacyContractAddress == address(0)) {
            // Zero address means no previous contract needs migration.
            legacyContract = address(0);
        } else {
            if (
                legacyContractAddress == address(this) ||
                legacyContractAddress == msg.sender
            ) {
                revert InvalidRecipient();
            }

            legacyContract = legacyContractAddress;
        }

        primaryAdministrator = msg.sender;

        administrators[msg.sender] = true;

        administratorList.push(msg.sender);
        administratorIndexPlusOne[msg.sender] = 1;

        administratorCount = 1;

        emit AdministratorAdded(
            msg.sender,
            msg.sender,
            block.timestamp
        );
    }

    // =============================================================
    // MODIFIERS
    // =============================================================

    modifier onlyAdministrator() {
        if (!administrators[msg.sender]) {
            revert UnauthorizedPersonnel();
        }

        _;
    }

    // =============================================================
    // DONATION FUNCTIONS
    // =============================================================

    // Direct ETH transfers are recorded as General / Unspecified.
    // If ETH arrives from the previous contract, it is classified
    // as migrated funds, not a new donor contribution.

    receive() external payable {
        if (msg.value == 0) {
            revert InvalidAmount();
        }

        if (
            legacyContract != address(0) &&
            msg.sender == legacyContract
        ) {
            legacyMigratedAmount += msg.value;
            totalFundsReceived += msg.value;

            generalBalance += msg.value;

            emit LegacyFundsMigrated(
                msg.sender,
                address(this),
                msg.value,
                block.timestamp
            );
        } else {
            _recordDonation(
                CAUSE_UNSPECIFIED,
                DIRECT_DONATION_NARRATION
            );
        }
    }

    // Donors select one of the four causes or General / Unspecified.
    // All donations enter the same physical charity wallet.

    function donateToCharity(
        uint8 causeId,
        string calldata narration
    ) external payable {
        if (causeId > MAX_CAUSE_ID) {
            revert InvalidCause();
        }

        if (msg.value == 0) {
            revert InvalidAmount();
        }

        _validateNarration(narration);

        _recordDonation(causeId, narration);
    }

    function _recordDonation(
        uint8 causeId,
        string memory narration
    ) internal {
        totalDonated += msg.value;
        totalFundsReceived += msg.value;

        donationsByCause[causeId] += msg.value;

        if (causeId == CAUSE_UNSPECIFIED) {
            generalBalance += msg.value;
        } else {
            causeBalances[causeId] += msg.value;
        }

        emit CharityDonationReceived(
            msg.sender,
            address(this),
            causeId,
            msg.value,
            narration,
            block.timestamp
        );
    }

    // =============================================================
    // BALANCE AND DONATION INFORMATION
    // =============================================================

    function getCharityBalance()
        external
        view
        onlyAdministrator
        returns (uint256)
    {
        return address(this).balance;
    }

    // Returns the available balance for one category.
    // Category 0 includes any unallocated ETH detected in the wallet.

    function getFundBalance(
        uint8 fundCategory
    ) external view returns (uint256) {
        if (fundCategory > MAX_CAUSE_ID) {
            revert InvalidFundCategory();
        }

        if (fundCategory == CAUSE_UNSPECIFIED) {
            return generalBalance + _unallocatedBalance();
        }

        return causeBalances[fundCategory];
    }

    // Array order:
    // [0] General
    // [1] Clean Water
    // [2] Rural Education
    // [3] Medical Relief
    // [4] Reforestation

    function getAllFundBalances()
        external
        view
        returns (uint256[5] memory balances)
    {
        balances[0] = generalBalance + _unallocatedBalance();

        for (
            uint8 causeId = 1;
            causeId <= MAX_CAUSE_ID;
            causeId++
        ) {
            balances[causeId] = causeBalances[causeId];
        }
    }

    function getCauseDonationTotal(
        uint8 causeId
    ) external view returns (uint256) {
        if (causeId > MAX_CAUSE_ID) {
            revert InvalidCause();
        }

        return donationsByCause[causeId];
    }

    function isAdministrator(
        address wallet
    ) external view returns (bool) {
        return administrators[wallet];
    }

    function getAdministrators()
        external
        view
        returns (address[] memory)
    {
        return administratorList;
    }

    // Anyone can reconcile ETH received outside the normal donation
    // flow, such as forced ETH, into the General / Unspecified fund.

    function syncUnallocatedFunds()
        external
        returns (uint256 amountAssigned)
    {
        amountAssigned = _syncUnallocatedFunds();
    }

    // =============================================================
    // ADMINISTRATOR MANAGEMENT
    // =============================================================

    // Any registered administrator can add another administrator.
    // Four administrators maximum, including the primary.

    function addAdministrator(
        address newAdministrator
    ) external onlyAdministrator {
        if (
            newAdministrator == address(0) ||
            newAdministrator == address(this)
        ) {
            revert InvalidRecipient();
        }

        if (administrators[newAdministrator]) {
            revert AdministratorAlreadyExists();
        }

        if (administratorCount >= MAX_ADMINISTRATORS) {
            revert MaximumAdministratorsReached();
        }

        administrators[newAdministrator] = true;

        administratorList.push(newAdministrator);

        administratorIndexPlusOne[newAdministrator] =
            administratorList.length;

        administratorCount++;

        emit AdministratorAdded(
            newAdministrator,
            msg.sender,
            block.timestamp
        );
    }

    // Only the primary administrator can remove another administrator.
    // The primary administrator cannot remove themselves.

    function removeAdministrator(
        address administrator
    ) external onlyAdministrator {
        if (msg.sender != primaryAdministrator) {
            revert OnlyPrimaryAdministratorCanRemove();
        }

        if (administrator == primaryAdministrator) {
            revert CannotRemovePrimaryAdministrator();
        }

        if (!administrators[administrator]) {
            revert AdministratorDoesNotExist();
        }

        if (administratorCount <= 1) {
            revert CannotRemoveLastAdministrator();
        }

        administrators[administrator] = false;

        uint256 index =
            administratorIndexPlusOne[administrator] - 1;

        uint256 lastIndex = administratorList.length - 1;

        if (index != lastIndex) {
            address lastAdministrator =
                administratorList[lastIndex];

            administratorList[index] = lastAdministrator;

            administratorIndexPlusOne[lastAdministrator] =
                index + 1;
        }

        administratorList.pop();

        delete administratorIndexPlusOne[administrator];

        administratorCount--;

        emit AdministratorRemoved(
            administrator,
            msg.sender,
            block.timestamp
        );
    }

    // The new primary administrator must already be registered.
    // The previous primary remains a registered administrator.

    function transferPrimaryAdministrator(
        address newPrimaryAdministrator
    ) external {
        if (msg.sender != primaryAdministrator) {
            revert OnlyPrimaryAdministratorCanTransfer();
        }

        if (
            newPrimaryAdministrator == address(0) ||
            newPrimaryAdministrator == address(this)
        ) {
            revert InvalidRecipient();
        }

        if (newPrimaryAdministrator == primaryAdministrator) {
            revert PrimaryAdministratorUnchanged();
        }

        if (!administrators[newPrimaryAdministrator]) {
            revert NewPrimaryMustBeAdministrator();
        }

        address previousPrimaryAdministrator =
            primaryAdministrator;

        primaryAdministrator = newPrimaryAdministrator;

        emit PrimaryAdministratorTransferred(
            previousPrimaryAdministrator,
            newPrimaryAdministrator,
            block.timestamp
        );
    }

    // =============================================================
    // CAUSE-SPECIFIC TRANSFER
    // =============================================================

    // Any administrator can transfer funds allocated to a particular
    // cause to an explicitly supplied destination wallet.

    function transferCauseFunds(
        uint8 causeId,
        address payable recipient,
        uint256 amount,
        string calldata narration
    ) external nonReentrant onlyAdministrator {
        if (
            causeId == CAUSE_UNSPECIFIED ||
            causeId > MAX_CAUSE_ID
        ) {
            revert InvalidCause();
        }

        _transferFromFund(
            causeId,
            recipient,
            amount,
            narration
        );
    }

    // =============================================================
    // GENERAL FUND TRANSFER
    // =============================================================

    // Any administrator can transfer General / Unspecified funds
    // to an explicitly supplied destination wallet.

    function transferGeneralFunds(
        address payable recipient,
        uint256 amount,
        string calldata narration
    ) external nonReentrant onlyAdministrator {
        _transferFromFund(
            CAUSE_UNSPECIFIED,
            recipient,
            amount,
            narration
        );
    }

    // =============================================================
    // TRANSFER ALL FUNDS
    // =============================================================

    // Any registered administrator can transfer the entire available
    // charity balance to an explicitly supplied destination wallet.

    function transferAllFunds(
        address payable recipient,
        string calldata narration
    ) external nonReentrant onlyAdministrator {
        _validateRecipient(recipient);
        _validateNarration(narration);

        // Assign unexpected or forcibly received ETH to General.
        _syncUnallocatedFunds();

        uint256 totalAmount = address(this).balance;

        if (totalAmount == 0) {
            revert NothingToTransfer();
        }

        uint256[5] memory allocations;

        allocations[0] = generalBalance;

        for (
            uint8 causeId = 1;
            causeId <= MAX_CAUSE_ID;
            causeId++
        ) {
            allocations[causeId] = causeBalances[causeId];
        }

        // Clear all category balances before the external call.
        generalBalance = 0;

        for (
            uint8 causeId = 1;
            causeId <= MAX_CAUSE_ID;
            causeId++
        ) {
            causeBalances[causeId] = 0;
        }

        // Account for the entire outgoing transfer.
        totalTransferred += totalAmount;
        totalOutgoingFunds += totalAmount;

        for (
            uint8 fundCategory = 0;
            fundCategory <= MAX_CAUSE_ID;
            fundCategory++
        ) {
            transfersByFund[fundCategory] +=
                allocations[fundCategory];
        }

        emit CharityAllFundsTransferred(
            msg.sender,
            recipient,
            totalAmount,
            allocations,
            narration,
            block.timestamp
        );

        _sendCharityFunds(recipient, totalAmount);
    }

    // =============================================================
    // INTERNAL CATEGORY TRANSFER
    // =============================================================

    function _transferFromFund(
        uint8 fundCategory,
        address payable recipient,
        uint256 amount,
        string memory narration
    ) internal {
        _validateRecipient(recipient);
        _validateNarration(narration);

        if (amount == 0) {
            revert InvalidAmount();
        }

        uint256 availableBalance;

        if (fundCategory == CAUSE_UNSPECIFIED) {
            availableBalance =
                generalBalance + _unallocatedBalance();
        } else {
            availableBalance = causeBalances[fundCategory];
        }

        if (amount > availableBalance) {
            revert InsufficientFunds(
                availableBalance,
                amount
            );
        }

        uint256 actualBalance = address(this).balance;

        if (amount > actualBalance) {
            revert InsufficientFunds(
                actualBalance,
                amount
            );
        }

        // Update accounting before transferring ETH.
        if (fundCategory == CAUSE_UNSPECIFIED) {
            _syncUnallocatedFunds();
            generalBalance -= amount;
        } else {
            causeBalances[fundCategory] -= amount;
        }

        transfersByFund[fundCategory] += amount;

        totalTransferred += amount;
        totalOutgoingFunds += amount;

        emit CharityFundsTransferred(
            msg.sender,
            recipient,
            fundCategory,
            amount,
            narration,
            block.timestamp
        );

        _sendCharityFunds(recipient, amount);
    }

    // =============================================================
    // ACCOUNTING RECONCILIATION
    // =============================================================

    function _trackedBalance()
        internal
        view
        returns (uint256 tracked)
    {
        tracked = generalBalance;

        for (
            uint8 causeId = 1;
            causeId <= MAX_CAUSE_ID;
            causeId++
        ) {
            tracked += causeBalances[causeId];
        }
    }

    function _unallocatedBalance()
        internal
        view
        returns (uint256)
    {
        uint256 tracked = _trackedBalance();
        uint256 actual = address(this).balance;

        if (actual < tracked) {
            revert AccountingInvariantViolation();
        }

        return actual - tracked;
    }

    function _syncUnallocatedFunds()
        internal
        returns (uint256 amountAssigned)
    {
        uint256 tracked = _trackedBalance();
        uint256 actual = address(this).balance;

        if (actual < tracked) {
            revert AccountingInvariantViolation();
        }

        amountAssigned = actual - tracked;

        if (amountAssigned > 0) {
            generalBalance += amountAssigned;
            totalFundsReceived += amountAssigned;

            emit UnallocatedFundsAssignedToGeneral(
                amountAssigned,
                block.timestamp
            );
        }
    }

    // =============================================================
    // VALIDATION
    // =============================================================

    function _validateRecipient(
        address payable recipient
    ) internal view {
        if (
            recipient == address(0) ||
            recipient == address(this)
        ) {
            revert InvalidRecipient();
        }
    }

    function _validateNarration(
        string memory narration
    ) internal pure {
        uint256 narrationLength = bytes(narration).length;

        if (
            narrationLength == 0 ||
            narrationLength > MAX_NARRATION_BYTES
        ) {
            revert InvalidNarration();
        }
    }

    // =============================================================
    // INTERNAL ETH TRANSFER
    // =============================================================

    function _sendCharityFunds(
        address payable recipient,
        uint256 amount
    ) internal {
        // Intentional arbitrary recipient: administrators must be able
        // to send charity funds to any valid destination wallet.
        // Protected by onlyAdministrator, nonReentrant and recipient checks.
        // forge-lint: disable-next-line(arbitrary-send-eth)
        (bool success, ) = recipient.call{value: amount}("");

        if (!success) {
            revert TransferFailed();
        }
    }
}