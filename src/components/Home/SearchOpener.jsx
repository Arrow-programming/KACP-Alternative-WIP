const SearchOpener = ({isToggled, setToggled}) => {
    const symbol = isToggled ? "zoom_out" : "zoom_in"
    return (
        <button 
            onClick={() => {setToggled(!isToggled)}}
            className="search-button material-symbols-outlined"
        >
            {symbol}
        </button>
    );
}
export default SearchOpener