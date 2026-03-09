import { expect } from "chai";
import hre from "hardhat";
const { ethers } = hre;

describe("PulsarGuardian", function () {
  let guardian;
  let owner;
  let addr1;
  let addr2;
  let treasury;

  beforeEach(async function () {
    [owner, addr1, addr2, treasury] = await ethers.getSigners();
    const PulsarGuardian = await ethers.getContractFactory("PulsarGuardian");
    guardian = await PulsarGuardian.deploy(treasury.address);
    await guardian.waitForDeployment();
  });

  it("Should set the right owner", async function () {
    expect(await guardian.owner()).to.equal(owner.address);
  });

  it("Should set the treasury", async function () {
    expect(await guardian.treasury()).to.equal(treasury.address);
  });

  it("Should allow user to activate guardian", async function () {
    await guardian.connect(addr1).activateGuardian(1); // 1 = MANUAL
    expect(await guardian.isGuardianActive(addr1.address)).to.be.true;
  });

  it("Should allow user to deactivate", async function () {
    await guardian.connect(addr1).activateGuardian(2); // 2 = AUTOMATIC
    expect(await guardian.isGuardianActive(addr1.address)).to.be.true;

    await guardian.connect(addr1).deactivateGuardian();
    expect(await guardian.isGuardianActive(addr1.address)).to.be.false;
  });

  it("Should allow owner to whitelist strategy", async function () {
    await guardian.setStrategyWhitelist(addr1.address, true);
    expect(await guardian.whitelistedStrategies(addr1.address)).to.be.true;
  });

  it("Should allow owner to authorize agent", async function () {
    await guardian.setAgentAuthorization(addr1.address, true);
    expect(await guardian.authorizedAgents(addr1.address)).to.be.true;
  });

  it("Should not allow non-owner to whitelist strategy", async function () {
    await expect(
      guardian.connect(addr1).setStrategyWhitelist(addr2.address, true),
    ).to.be.reverted;
  });

  it("Should allow user to set preferred strategy", async function () {
    await guardian.connect(addr1).setPreferredStrategy(2);
    expect(await guardian.userPreferredStrategy(addr1.address)).to.equal(2);
  });

  describe("Admin Functions", function () {
    it("Should allow owner to pause and unpause", async function () {
      await guardian.pause();
      expect(await guardian.paused()).to.be.true;

      await guardian.unpause();
      expect(await guardian.paused()).to.be.false;
    });

    it("Should revert pausing if not owner", async function () {
      await expect(
        guardian.connect(addr1).pause(),
      ).to.be.revertedWithCustomError(guardian, "OwnableUnauthorizedAccount");
    });

    it("Should allow owner to update treasury", async function () {
      await guardian.setTreasury(addr2.address);
      expect(await guardian.treasury()).to.equal(addr2.address);
    });

    it("Should allow owner to update auto fee BPS", async function () {
      await guardian.setAutoFeeBps(200);
      expect(await guardian.AUTO_FEE_BPS()).to.equal(200);
    });

    it("Should revert auto fee BPS if higher than 5%", async function () {
      await expect(guardian.setAutoFeeBps(600)).to.be.revertedWithCustomError(
        guardian,
        "FeeTooHigh",
      );
    });

    it("Should allow owner to set accepted fee token", async function () {
      await guardian.setAcceptedFeeToken(addr1.address, true);
      expect(await guardian.acceptedFeeTokens(addr1.address)).to.be.true;

      await guardian.setAcceptedFeeToken(addr1.address, false);
      expect(await guardian.acceptedFeeTokens(addr1.address)).to.be.false;
    });

    it("Should revert setting accepted fee token if address zero", async function () {
      await expect(
        guardian.setAcceptedFeeToken(ethers.ZeroAddress, true),
      ).to.be.revertedWithCustomError(guardian, "InvalidFeeToken");
    });
  });
});
