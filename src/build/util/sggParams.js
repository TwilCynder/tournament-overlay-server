/** 
 * sggog_addr, no_sggog, slow_mode
 * @param {import("@twilcynder/arguments-parser").ArgumentsManager} am
 */
export function addSGGParams(am){
    am
        .addOption(["-a", "--sggog-addr"], {description: "Address at which to find startgg-oauth-gate ; will be used to find a token if specified, unless one is already present in the environment variables"}, true)
        .addSwitch(["-N", "--no-sggog"], {description: "Do not use SGGOG to find an API token"}, true)
        .addSwitch(["-S", "--slow-mode"], {description: "Sends only one request at a time ; slower, but lower risk of failing whe start.gg's API backend is struggling"})
}

/** @param {boolean?} no_sggog @param {string?} sggog_addr  */
export function getSggogAddress(no_sggog, sggog_addr){
    if (no_sggog) return null;
    if (!sggog_addr) sggog_addr = null;
    return sggog_addr ?? process.env.SGGOG_ADDR ?? "localhost:54301";
}